import crypto from "node:crypto";
import { and, asc, desc, eq, gt, ilike, isNull, or } from "drizzle-orm";
import { auditLog } from "@/lib/audit";
import {
  decryptJson,
  decryptString,
  encryptJson,
  encryptString,
  generateSecureToken,
  sha256Hex,
} from "@/lib/crypto";
import { getDb, type MentalistyDb } from "@/lib/db";
import {
  type AnamnesisQuestionItem,
  DEFAULT_ANAMNESIS_SCHEMA,
  organization,
  organizationSettings,
  patientAnamneses,
  patientIntakeTokens,
  patients,
  psychologistProfiles,
  user,
} from "@/lib/db/schema";
import {
  formatCpf,
  normalizeDigits,
  parseBrlToCents,
} from "@/lib/validators";
import {
  LGPD_CURRENT_CONSENT_VERSION,
  type PatientFormInput,
  type PublicIntakeSubmissionInput,
} from "./validators";

export interface TenantActorContext {
  userId: string;
  organizationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertValidPatientUuid(patientId: string): void {
  if (!UUID_REGEX.test(patientId)) {
    throw new PatientNotFoundError();
  }
}

export class PatientNotFoundError extends Error {
  constructor(message = "Paciente não encontrado neste consultório.") {
    super(message);
    this.name = "PatientNotFoundError";
  }
}

export class IntakeTokenError extends Error {
  readonly code: "INVALID" | "EXPIRED" | "USED";
  constructor(code: "INVALID" | "EXPIRED" | "USED", message: string) {
    super(message);
    this.name = "IntakeTokenError";
    this.code = code;
  }
}

function maskCpf(plainDigits: string): string {
  const formatted = formatCpf(plainDigits);
  return `${formatted.slice(0, 3)}.***.***-${formatted.slice(-2)}`;
}

export interface PatientListItem {
  id: string;
  fullName: string;
  socialName: string | null;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
  phoneWhatsapp: string | null;
  email: string | null;
  billingMode: "PER_SESSION" | "PACKAGE_MONTHLY";
  defaultModality: "ONLINE" | "IN_PERSON";
  defaultSessionPriceCents: number | null;
  lgpdConsentAt: Date | null;
  hasAnamnesis: boolean;
  createdAt: Date;
}

export interface PatientMetrics {
  total: number;
  active: number;
  paused: number;
  archived: number;
  withLgpdConsent: number;
  withAnamnesis: number;
}

export async function getPatientMetrics(
  organizationId: string,
  db: MentalistyDb = getDb(),
): Promise<PatientMetrics> {
  const rows = await db
    .select({
      id: patients.id,
      status: patients.status,
      lgpdConsentAt: patients.lgpdConsentAt,
      anamnesisId: patientAnamneses.id,
    })
    .from(patients)
    .leftJoin(patientAnamneses, eq(patientAnamneses.patientId, patients.id))
    .where(eq(patients.organizationId, organizationId));

  let active = 0;
  let paused = 0;
  let archived = 0;
  let withLgpdConsent = 0;
  let withAnamnesis = 0;

  for (const row of rows) {
    if (row.status === "ACTIVE") active++;
    else if (row.status === "PAUSED") paused++;
    else if (row.status === "ARCHIVED") archived++;
    if (row.lgpdConsentAt) withLgpdConsent++;
    if (row.anamnesisId) withAnamnesis++;
  }

  return {
    total: rows.length,
    active,
    paused,
    archived,
    withLgpdConsent,
    withAnamnesis,
  };
}

export async function listPatients(
  organizationId: string,
  filters?: { search?: string; status?: "ALL" | "ACTIVE" | "PAUSED" | "ARCHIVED" },
  db: MentalistyDb = getDb(),
): Promise<PatientListItem[]> {
  const conditions = [eq(patients.organizationId, organizationId)];

  if (filters?.status && filters.status !== "ALL") {
    conditions.push(eq(patients.status, filters.status));
  }

  const trimmedSearch = filters?.search?.trim();
  if (trimmedSearch) {
    const pattern = `%${trimmedSearch}%`;
    const searchCond = or(
      ilike(patients.fullName, pattern),
      ilike(patients.socialName, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }

  const rows = await db
    .select({
      id: patients.id,
      fullName: patients.fullName,
      socialName: patients.socialName,
      status: patients.status,
      phoneWhatsapp: patients.phoneWhatsapp,
      email: patients.email,
      billingMode: patients.billingMode,
      defaultModality: patients.defaultModality,
      defaultSessionPriceCents: patients.defaultSessionPriceCents,
      lgpdConsentAt: patients.lgpdConsentAt,
      createdAt: patients.createdAt,
      anamnesisId: patientAnamneses.id,
    })
    .from(patients)
    .leftJoin(patientAnamneses, eq(patientAnamneses.patientId, patients.id))
    .where(and(...conditions))
    .orderBy(asc(patients.fullName));

  return rows.map((row) => ({
    id: row.id,
    fullName: row.fullName,
    socialName: row.socialName,
    status: row.status,
    phoneWhatsapp: row.phoneWhatsapp,
    email: row.email,
    billingMode: row.billingMode,
    defaultModality: row.defaultModality,
    defaultSessionPriceCents: row.defaultSessionPriceCents,
    lgpdConsentAt: row.lgpdConsentAt,
    hasAnamnesis: Boolean(row.anamnesisId),
    createdAt: row.createdAt,
  }));
}

export interface PatientDetail {
  id: string;
  organizationId: string;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
  fullName: string;
  socialName: string | null;
  birthDate: string | null;
  cpfMasked: string | null;
  hasCpf: boolean;
  email: string | null;
  phoneWhatsapp: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
  payerIsPatient: boolean;
  payerName: string | null;
  payerCpfMasked: string | null;
  hasPayerCpf: boolean;
  billingMode: "PER_SESSION" | "PACKAGE_MONTHLY";
  defaultSessionPriceCents: number | null;
  defaultModality: "ONLINE" | "IN_PERSON";
  telehealthUrl: string | null;
  lgpdConsentAt: Date | null;
  lgpdConsentVersion: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  anamnesisQuestions: AnamnesisQuestionItem[];
  anamnesis: {
    answers: Record<string, string>;
    filledBy: "PATIENT_LINK" | "PSYCHOLOGIST";
    submittedAt: Date | null;
    updatedAt: Date;
  } | null;
  activeIntakeToken: {
    id: string;
    expiresAt: Date;
    createdAt: Date;
  } | null;
}

export async function getPatientById(
  ctx: TenantActorContext,
  patientId: string,
  options?: { auditAnamnesisRead?: boolean },
  db: MentalistyDb = getDb(),
): Promise<PatientDetail> {
  assertValidPatientUuid(patientId);
  const [row] = await db
    .select()
    .from(patients)
    .where(
      and(
        eq(patients.id, patientId),
        eq(patients.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new PatientNotFoundError();
  }

  const [orgSettingsRow] = await db
    .select({ defaultAnamnesisSchema: organizationSettings.defaultAnamnesisSchema })
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, ctx.organizationId))
    .limit(1);

  const [anamnesisRow] = await db
    .select()
    .from(patientAnamneses)
    .where(
      and(
        eq(patientAnamneses.patientId, row.id),
        eq(patientAnamneses.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  const [activeTokenRow] = await db
    .select({
      id: patientIntakeTokens.id,
      expiresAt: patientIntakeTokens.expiresAt,
      createdAt: patientIntakeTokens.createdAt,
    })
    .from(patientIntakeTokens)
    .where(
      and(
        eq(patientIntakeTokens.patientId, row.id),
        eq(patientIntakeTokens.organizationId, ctx.organizationId),
        isNull(patientIntakeTokens.usedAt),
        gt(patientIntakeTokens.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(patientIntakeTokens.createdAt))
    .limit(1);

  let cpfMasked: string | null = null;
  if (row.cpfEnc) {
    const plain = decryptString(row.cpfEnc, {
      organizationId: ctx.organizationId,
      entityType: "patient_cpf",
      entityId: row.id,
    });
    cpfMasked = maskCpf(plain);
  }

  let payerCpfMasked: string | null = null;
  if (row.payerCpfEnc) {
    const plain = decryptString(row.payerCpfEnc, {
      organizationId: ctx.organizationId,
      entityType: "patient_payer_cpf",
      entityId: row.id,
    });
    payerCpfMasked = maskCpf(plain);
  }

  let decryptedAnamnesis: PatientDetail["anamnesis"] = null;
  if (anamnesisRow) {
    const answers = decryptJson<Record<string, string>>(anamnesisRow.answersEnc, {
      organizationId: ctx.organizationId,
      entityType: "patient_anamnesis",
      entityId: row.id,
    });
    decryptedAnamnesis = {
      answers,
      filledBy: anamnesisRow.filledBy,
      submittedAt: anamnesisRow.submittedAt,
      updatedAt: anamnesisRow.updatedAt,
    };

    if (options?.auditAnamnesisRead) {
      await auditLog(
        {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          action: "ANAMNESIS_VIEWED",
          resourceType: "patient_anamnesis",
          resourceId: anamnesisRow.id,
          metadata: { patientId: row.id },
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        },
        db,
      );
    }
  }

  return {
    id: row.id,
    organizationId: row.organizationId,
    status: row.status,
    fullName: row.fullName,
    socialName: row.socialName,
    birthDate: row.birthDate,
    cpfMasked,
    hasCpf: Boolean(row.cpfEnc),
    email: row.email,
    phoneWhatsapp: row.phoneWhatsapp,
    emergencyContactName: row.emergencyContactName,
    emergencyContactPhone: row.emergencyContactPhone,
    emergencyContactRelation: row.emergencyContactRelation,
    payerIsPatient: row.payerIsPatient,
    payerName: row.payerName,
    payerCpfMasked,
    hasPayerCpf: Boolean(row.payerCpfEnc),
    billingMode: row.billingMode,
    defaultSessionPriceCents: row.defaultSessionPriceCents,
    defaultModality: row.defaultModality,
    telehealthUrl: row.telehealthUrl,
    lgpdConsentAt: row.lgpdConsentAt,
    lgpdConsentVersion: row.lgpdConsentVersion,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    anamnesisQuestions:
      orgSettingsRow?.defaultAnamnesisSchema?.length
        ? orgSettingsRow.defaultAnamnesisSchema
        : DEFAULT_ANAMNESIS_SCHEMA,
    anamnesis: decryptedAnamnesis,
    activeIntakeToken: activeTokenRow ?? null,
  };
}

export async function createPatient(
  ctx: TenantActorContext,
  input: PatientFormInput,
  db: MentalistyDb = getDb(),
): Promise<{ id: string }> {
  const patientId = crypto.randomUUID();
  const now = new Date();

  const cpfDigits = input.cpf ? normalizeDigits(input.cpf) : "";
  const cpfEnc =
    cpfDigits.length === 11
      ? encryptString(cpfDigits, {
          organizationId: ctx.organizationId,
          entityType: "patient_cpf",
          entityId: patientId,
        }).ciphertext
      : null;

  const payerCpfDigits =
    !input.payerIsPatient && input.payerCpf
      ? normalizeDigits(input.payerCpf)
      : "";
  const payerCpfEnc =
    payerCpfDigits.length === 11
      ? encryptString(payerCpfDigits, {
          organizationId: ctx.organizationId,
          entityType: "patient_payer_cpf",
          entityId: patientId,
        }).ciphertext
      : null;

  const customPriceCents = input.defaultSessionPriceBrl?.trim()
    ? parseBrlToCents(input.defaultSessionPriceBrl)
    : null;

  await db.insert(patients).values({
    id: patientId,
    organizationId: ctx.organizationId,
    primaryPsychologistId: ctx.userId,
    status: "ACTIVE",
    fullName: input.fullName,
    socialName: input.socialName || null,
    birthDate: input.birthDate || null,
    cpfEnc,
    email: input.email || null,
    phoneWhatsapp: input.phoneWhatsapp || null,
    emergencyContactName: input.emergencyContactName || null,
    emergencyContactPhone: input.emergencyContactPhone || null,
    emergencyContactRelation: input.emergencyContactRelation || null,
    payerIsPatient: input.payerIsPatient,
    payerName: input.payerIsPatient ? null : input.payerName || null,
    payerCpfEnc,
    billingMode: input.billingMode,
    defaultSessionPriceCents: customPriceCents,
    defaultModality: input.defaultModality,
    telehealthUrl: input.telehealthUrl || null,
    createdAt: now,
    updatedAt: now,
  });

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "PATIENT_CREATED",
      resourceType: "patient",
      resourceId: patientId,
      metadata: {
        billingMode: input.billingMode,
        defaultModality: input.defaultModality,
        payerIsPatient: input.payerIsPatient,
        hasCpf: Boolean(cpfEnc),
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    db,
  );

  return { id: patientId };
}

export async function updatePatient(
  ctx: TenantActorContext,
  patientId: string,
  input: PatientFormInput,
  db: MentalistyDb = getDb(),
): Promise<void> {
  assertValidPatientUuid(patientId);
  const [existing] = await db
    .select()
    .from(patients)
    .where(
      and(
        eq(patients.id, patientId),
        eq(patients.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new PatientNotFoundError();
  }

  const cpfDigits = input.cpf ? normalizeDigits(input.cpf) : "";
  const cpfEnc =
    cpfDigits.length === 11
      ? encryptString(cpfDigits, {
          organizationId: ctx.organizationId,
          entityType: "patient_cpf",
          entityId: patientId,
        }).ciphertext
      : existing.cpfEnc;

  let payerCpfEnc: string | null = existing.payerCpfEnc;
  if (input.payerIsPatient) {
    payerCpfEnc = null;
  } else {
    const payerDigits = input.payerCpf ? normalizeDigits(input.payerCpf) : "";
    if (payerDigits.length === 11) {
      payerCpfEnc = encryptString(payerDigits, {
        organizationId: ctx.organizationId,
        entityType: "patient_payer_cpf",
        entityId: patientId,
      }).ciphertext;
    }
  }

  const customPriceCents = input.defaultSessionPriceBrl?.trim()
    ? parseBrlToCents(input.defaultSessionPriceBrl)
    : null;

  await db
    .update(patients)
    .set({
      fullName: input.fullName,
      socialName: input.socialName || null,
      birthDate: input.birthDate || null,
      cpfEnc,
      email: input.email || null,
      phoneWhatsapp: input.phoneWhatsapp || null,
      emergencyContactName: input.emergencyContactName || null,
      emergencyContactPhone: input.emergencyContactPhone || null,
      emergencyContactRelation: input.emergencyContactRelation || null,
      payerIsPatient: input.payerIsPatient,
      payerName: input.payerIsPatient ? null : input.payerName || null,
      payerCpfEnc,
      billingMode: input.billingMode,
      defaultSessionPriceCents: customPriceCents,
      defaultModality: input.defaultModality,
      telehealthUrl: input.telehealthUrl || null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(patients.id, patientId),
        eq(patients.organizationId, ctx.organizationId),
      ),
    );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "PATIENT_UPDATED",
      resourceType: "patient",
      resourceId: patientId,
      metadata: {
        billingMode: input.billingMode,
        payerIsPatient: input.payerIsPatient,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    db,
  );
}

/**
 * Safe status update & archiving. Following CFP Res. 01/2009 (minimum 5-year retention),
 * patients are archived instead of physically deleted.
 */
export async function updatePatientStatus(
  ctx: TenantActorContext,
  patientId: string,
  status: "ACTIVE" | "PAUSED" | "ARCHIVED",
  db: MentalistyDb = getDb(),
): Promise<void> {
  assertValidPatientUuid(patientId);
  const [existing] = await db
    .select({ id: patients.id, status: patients.status })
    .from(patients)
    .where(
      and(
        eq(patients.id, patientId),
        eq(patients.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new PatientNotFoundError();
  }

  const now = new Date();
  await db
    .update(patients)
    .set({
      status,
      archivedAt: status === "ARCHIVED" ? now : null,
      updatedAt: now,
    })
    .where(
      and(
        eq(patients.id, patientId),
        eq(patients.organizationId, ctx.organizationId),
      ),
    );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: status === "ARCHIVED" ? "PATIENT_ARCHIVED" : "PATIENT_RESTORED",
      resourceType: "patient",
      resourceId: patientId,
      metadata: { previousStatus: existing.status, newStatus: status },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    db,
  );
}

export async function savePatientAnamnesisByPsychologist(
  ctx: TenantActorContext,
  patientId: string,
  answers: Record<string, string>,
  db: MentalistyDb = getDb(),
): Promise<void> {
  assertValidPatientUuid(patientId);
  const [existing] = await db
    .select({ id: patients.id })
    .from(patients)
    .where(
      and(
        eq(patients.id, patientId),
        eq(patients.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new PatientNotFoundError();
  }

  const encrypted = encryptJson(answers, {
    organizationId: ctx.organizationId,
    entityType: "patient_anamnesis",
    entityId: patientId,
  });

  const now = new Date();
  await db
    .insert(patientAnamneses)
    .values({
      organizationId: ctx.organizationId,
      patientId,
      answersEnc: encrypted.ciphertext,
      keyVersion: encrypted.keyVersion,
      filledBy: "PSYCHOLOGIST",
      submittedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: patientAnamneses.patientId,
      set: {
        answersEnc: encrypted.ciphertext,
        keyVersion: encrypted.keyVersion,
        updatedAt: now,
      },
    });

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "ANAMNESIS_UPDATED",
      resourceType: "patient_anamnesis",
      resourceId: patientId,
      metadata: { filledBy: "PSYCHOLOGIST", answeredFieldsCount: Object.keys(answers).length },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    db,
  );
}

// =============================================================================
// Public Intake Link & LGPD Anamnesis Flow
// =============================================================================

export async function createPatientIntakeToken(
  ctx: TenantActorContext,
  patientId: string,
  options?: { expiresInDays?: number },
  db: MentalistyDb = getDb(),
): Promise<{
  tokenId: string;
  rawToken: string;
  expiresAt: Date;
  patientName: string;
  phoneWhatsapp: string | null;
}> {
  assertValidPatientUuid(patientId);
  const [patientRow] = await db
    .select({
      id: patients.id,
      fullName: patients.fullName,
      socialName: patients.socialName,
      phoneWhatsapp: patients.phoneWhatsapp,
    })
    .from(patients)
    .where(
      and(
        eq(patients.id, patientId),
        eq(patients.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!patientRow) {
    throw new PatientNotFoundError();
  }

  const now = new Date();
  const expiresInDays = options?.expiresInDays ?? 7;
  const expiresAt = new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000);

  // Expire any previous unused active tokens for this patient to enforce single active link
  await db
    .update(patientIntakeTokens)
    .set({ expiresAt: now })
    .where(
      and(
        eq(patientIntakeTokens.organizationId, ctx.organizationId),
        eq(patientIntakeTokens.patientId, patientId),
        isNull(patientIntakeTokens.usedAt),
        gt(patientIntakeTokens.expiresAt, now),
      ),
    );

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256Hex(rawToken);
  const tokenId = crypto.randomUUID();

  await db.insert(patientIntakeTokens).values({
    id: tokenId,
    organizationId: ctx.organizationId,
    patientId,
    tokenHash,
    expiresAt,
    createdByUserId: ctx.userId,
    createdAt: now,
  });

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "INTAKE_TOKEN_CREATED",
      resourceType: "patient_intake_token",
      resourceId: tokenId,
      metadata: {
        patientId,
        expiresInDays,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    db,
  );

  return {
    tokenId,
    rawToken,
    expiresAt,
    patientName: patientRow.socialName || patientRow.fullName,
    phoneWhatsapp: patientRow.phoneWhatsapp,
  };
}

export type PublicIntakeValidationResult =
  | { state: "invalid" }
  | { state: "expired" }
  | { state: "used"; organizationName: string }
  | {
      state: "valid";
      organizationName: string;
      psychologistName: string;
      psychologistCrp: string | null;
      expiresAt: Date;
      patientPrefill: {
        fullName: string;
        socialName: string;
        birthDate: string;
        email: string;
        phoneWhatsapp: string;
        emergencyContactName: string;
        emergencyContactPhone: string;
        emergencyContactRelation: string;
        payerIsPatient: boolean;
        payerName: string;
      };
      anamnesisQuestions: AnamnesisQuestionItem[];
    };

export async function validatePublicIntakeToken(
  rawToken: string,
  db: MentalistyDb = getDb(),
): Promise<PublicIntakeValidationResult> {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
    return { state: "invalid" };
  }

  const tokenHash = sha256Hex(rawToken);
  const [tokenRow] = await db
    .select({
      tokenId: patientIntakeTokens.id,
      organizationId: patientIntakeTokens.organizationId,
      patientId: patientIntakeTokens.patientId,
      expiresAt: patientIntakeTokens.expiresAt,
      usedAt: patientIntakeTokens.usedAt,
      orgName: organization.name,
      patientFullName: patients.fullName,
      patientSocialName: patients.socialName,
      patientBirthDate: patients.birthDate,
      patientEmail: patients.email,
      patientPhone: patients.phoneWhatsapp,
      emergencyContactName: patients.emergencyContactName,
      emergencyContactPhone: patients.emergencyContactPhone,
      emergencyContactRelation: patients.emergencyContactRelation,
      payerIsPatient: patients.payerIsPatient,
      payerName: patients.payerName,
      psychologistId: patients.primaryPsychologistId,
      psychologistName: user.name,
      psychologistCrp: psychologistProfiles.crpNumber,
      anamnesisSchema: organizationSettings.defaultAnamnesisSchema,
    })
    .from(patientIntakeTokens)
    .innerJoin(organization, eq(patientIntakeTokens.organizationId, organization.id))
    .innerJoin(patients, eq(patientIntakeTokens.patientId, patients.id))
    .innerJoin(user, eq(patients.primaryPsychologistId, user.id))
    .leftJoin(psychologistProfiles, eq(psychologistProfiles.userId, user.id))
    .leftJoin(
      organizationSettings,
      eq(organizationSettings.organizationId, organization.id),
    )
    .where(eq(patientIntakeTokens.tokenHash, tokenHash))
    .limit(1);

  if (!tokenRow) {
    return { state: "invalid" };
  }

  if (tokenRow.usedAt) {
    return { state: "used", organizationName: tokenRow.orgName };
  }

  if (tokenRow.expiresAt.getTime() <= Date.now()) {
    return { state: "expired" };
  }

  return {
    state: "valid",
    organizationName: tokenRow.orgName,
    psychologistName: tokenRow.psychologistName,
    psychologistCrp: tokenRow.psychologistCrp ?? null,
    expiresAt: tokenRow.expiresAt,
    patientPrefill: {
      fullName: tokenRow.patientFullName,
      socialName: tokenRow.patientSocialName ?? "",
      birthDate: tokenRow.patientBirthDate ?? "",
      email: tokenRow.patientEmail ?? "",
      phoneWhatsapp: tokenRow.patientPhone ?? "",
      emergencyContactName: tokenRow.emergencyContactName ?? "",
      emergencyContactPhone: tokenRow.emergencyContactPhone ?? "",
      emergencyContactRelation: tokenRow.emergencyContactRelation ?? "",
      payerIsPatient: tokenRow.payerIsPatient,
      payerName: tokenRow.payerName ?? "",
    },
    anamnesisQuestions:
      tokenRow.anamnesisSchema?.length
        ? tokenRow.anamnesisSchema
        : DEFAULT_ANAMNESIS_SCHEMA,
  };
}

export async function submitPublicIntake(
  rawToken: string,
  input: PublicIntakeSubmissionInput,
  meta: { ipAddress?: string | null; userAgent?: string | null },
  db: MentalistyDb = getDb(),
): Promise<{ organizationName: string }> {
  const tokenHash = sha256Hex(rawToken);
  const [tokenRow] = await db
    .select({
      tokenId: patientIntakeTokens.id,
      organizationId: patientIntakeTokens.organizationId,
      patientId: patientIntakeTokens.patientId,
      expiresAt: patientIntakeTokens.expiresAt,
      usedAt: patientIntakeTokens.usedAt,
      orgName: organization.name,
      existingCpfEnc: patients.cpfEnc,
      existingPayerCpfEnc: patients.payerCpfEnc,
      anamnesisSchema: organizationSettings.defaultAnamnesisSchema,
    })
    .from(patientIntakeTokens)
    .innerJoin(organization, eq(patientIntakeTokens.organizationId, organization.id))
    .innerJoin(patients, eq(patientIntakeTokens.patientId, patients.id))
    .leftJoin(
      organizationSettings,
      eq(organizationSettings.organizationId, organization.id),
    )
    .where(eq(patientIntakeTokens.tokenHash, tokenHash))
    .limit(1);

  if (!tokenRow) {
    throw new IntakeTokenError("INVALID", "Link de anamnese inválido.");
  }
  if (tokenRow.usedAt) {
    throw new IntakeTokenError(
      "USED",
      "Este link já foi preenchido anteriormente.",
    );
  }
  if (tokenRow.expiresAt.getTime() <= Date.now()) {
    throw new IntakeTokenError(
      "EXPIRED",
      "Este link expirou. Solicite um novo link ao seu psicólogo.",
    );
  }

  // Enforce required questions configured in the organization's anamnesis schema
  const questions = tokenRow.anamnesisSchema?.length
    ? tokenRow.anamnesisSchema
    : DEFAULT_ANAMNESIS_SCHEMA;

  for (const question of questions) {
    if (question.required && !input.answers[question.id]?.trim()) {
      throw new Error(`Responda a pergunta obrigatória: "${question.label}"`);
    }
  }

  const now = new Date();
  const cpfDigits = input.cpf ? normalizeDigits(input.cpf) : "";
  const cpfEnc =
    cpfDigits.length === 11
      ? encryptString(cpfDigits, {
          organizationId: tokenRow.organizationId,
          entityType: "patient_cpf",
          entityId: tokenRow.patientId,
        }).ciphertext
      : tokenRow.existingCpfEnc;

  let payerCpfEnc: string | null = tokenRow.existingPayerCpfEnc;
  if (input.payerIsPatient) {
    payerCpfEnc = null;
  } else {
    const payerDigits = input.payerCpf ? normalizeDigits(input.payerCpf) : "";
    if (payerDigits.length === 11) {
      payerCpfEnc = encryptString(payerDigits, {
        organizationId: tokenRow.organizationId,
        entityType: "patient_payer_cpf",
        entityId: tokenRow.patientId,
      }).ciphertext;
    }
  }

  const encryptedAnswers = encryptJson(input.answers, {
    organizationId: tokenRow.organizationId,
    entityType: "patient_anamnesis",
    entityId: tokenRow.patientId,
  });

  // Atomically consume the single-use token (guard against concurrent double-submit)
  const consumed = await db
    .update(patientIntakeTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(patientIntakeTokens.id, tokenRow.tokenId),
        isNull(patientIntakeTokens.usedAt),
      ),
    )
    .returning();

  if (consumed.length === 0) {
    throw new IntakeTokenError(
      "USED",
      "Este link já foi utilizado anteriormente.",
    );
  }

  await db
    .update(patients)
    .set({
      fullName: input.fullName,
      socialName: input.socialName || null,
      birthDate: input.birthDate || null,
      cpfEnc,
      email: input.email || null,
      phoneWhatsapp: input.phoneWhatsapp,
      emergencyContactName: input.emergencyContactName || null,
      emergencyContactPhone: input.emergencyContactPhone || null,
      emergencyContactRelation: input.emergencyContactRelation || null,
      payerIsPatient: input.payerIsPatient,
      payerName: input.payerIsPatient ? null : input.payerName || null,
      payerCpfEnc,
      lgpdConsentAt: now,
      lgpdConsentVersion: LGPD_CURRENT_CONSENT_VERSION,
      updatedAt: now,
    })
    .where(
      and(
        eq(patients.id, tokenRow.patientId),
        eq(patients.organizationId, tokenRow.organizationId),
      ),
    );

  await db
    .insert(patientAnamneses)
    .values({
      organizationId: tokenRow.organizationId,
      patientId: tokenRow.patientId,
      answersEnc: encryptedAnswers.ciphertext,
      keyVersion: encryptedAnswers.keyVersion,
      filledBy: "PATIENT_LINK",
      submittedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: patientAnamneses.patientId,
      set: {
        answersEnc: encryptedAnswers.ciphertext,
        keyVersion: encryptedAnswers.keyVersion,
        filledBy: "PATIENT_LINK",
        submittedAt: now,
        updatedAt: now,
      },
    });

  await auditLog(
    {
      organizationId: tokenRow.organizationId,
      actorUserId: null,
      action: "INTAKE_SUBMITTED",
      resourceType: "patient_intake_token",
      resourceId: tokenRow.tokenId,
      metadata: {
        patientId: tokenRow.patientId,
        lgpdConsentVersion: LGPD_CURRENT_CONSENT_VERSION,
        answeredFieldsCount: Object.keys(input.answers).length,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    },
    db,
  );

  return { organizationName: tokenRow.orgName };
}

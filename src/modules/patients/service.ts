import crypto from "node:crypto";
import { auditLog } from "@/lib/audit";
import {
  decryptJson,
  decryptString,
  encryptJson,
  encryptString,
  generateSecureToken,
  sha256Hex,
} from "@/lib/crypto";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import {
  type AnamnesisQuestionItem,
  DEFAULT_ANAMNESIS_SCHEMA,
  type IntakeTokenIndexDoc,
  type OrganizationDoc,
  type OrganizationSettingsDoc,
  type PatientAnamnesisDoc,
  type PatientDoc,
  type PsychologistProfileDoc,
  type UserDoc,
} from "@/lib/firebase/types";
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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TenantActorContext {
  userId: string;
  organizationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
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

function assertValidPatientUuid(patientId: string): void {
  if (!UUID_REGEX.test(patientId)) {
    throw new PatientNotFoundError();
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
  store: MentalistyStore = getStore(),
): Promise<PatientMetrics> {
  const rows = await store.listCollection<PatientDoc>(
    `organizations/${organizationId}/patients`,
  );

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
    if (row.hasAnamnesis) withAnamnesis++;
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
  store: MentalistyStore = getStore(),
): Promise<PatientListItem[]> {
  const rows = await store.listCollection<PatientDoc>(
    `organizations/${organizationId}/patients`,
  );

  const trimmedSearch = filters?.search?.trim().toLowerCase() ?? "";

  return rows
    .filter((row) => {
      if (filters?.status && filters.status !== "ALL" && row.status !== filters.status) {
        return false;
      }
      if (trimmedSearch) {
        const matchesFull = row.fullNameLower.includes(trimmedSearch);
        const matchesSocial = (row.socialNameLower ?? "").includes(trimmedSearch);
        return matchesFull || matchesSocial;
      }
      return true;
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"))
    .map((row) => ({
      id: row.id,
      fullName: row.fullName,
      socialName: row.socialName,
      status: row.status,
      phoneWhatsapp: row.phoneWhatsapp,
      email: row.email,
      billingMode: row.billingMode,
      defaultModality: row.defaultModality,
      defaultSessionPriceCents: row.defaultSessionPriceCents,
      lgpdConsentAt: row.lgpdConsentAt ? new Date(row.lgpdConsentAt) : null,
      hasAnamnesis: Boolean(row.hasAnamnesis),
      createdAt: new Date(row.createdAt),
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
  store: MentalistyStore = getStore(),
): Promise<PatientDetail> {
  assertValidPatientUuid(patientId);

  const row = await store.getDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
  );
  if (!row || row.organizationId !== ctx.organizationId) {
    throw new PatientNotFoundError();
  }

  const [orgSettingsDoc, anamnesisDoc, orgTokens] = await Promise.all([
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${ctx.organizationId}/settings/default`,
    ),
    store.getDoc<PatientAnamnesisDoc>(
      `organizations/${ctx.organizationId}/anamneses/${patientId}`,
    ),
    store.listCollection<IntakeTokenIndexDoc>(
      `organizations/${ctx.organizationId}/intake_tokens`,
    ),
  ]);

  const nowMs = Date.now();
  const activeTokenRow =
    orgTokens
      .filter(
        (t) => t.patientId === patientId && !t.usedAt && t.expiresAtMs > nowMs,
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;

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
  if (anamnesisDoc) {
    const answers = decryptJson<Record<string, string>>(anamnesisDoc.answersEnc, {
      organizationId: ctx.organizationId,
      entityType: "patient_anamnesis",
      entityId: row.id,
    });
    decryptedAnamnesis = {
      answers,
      filledBy: anamnesisDoc.filledBy,
      submittedAt: anamnesisDoc.submittedAt
        ? new Date(anamnesisDoc.submittedAt)
        : null,
      updatedAt: new Date(anamnesisDoc.updatedAt),
    };

    if (options?.auditAnamnesisRead) {
      await auditLog(
        {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          action: "ANAMNESIS_VIEWED",
          resourceType: "patient_anamnesis",
          resourceId: row.id,
          metadata: { patientId: row.id },
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        },
        store,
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
    lgpdConsentAt: row.lgpdConsentAt ? new Date(row.lgpdConsentAt) : null,
    lgpdConsentVersion: row.lgpdConsentVersion,
    archivedAt: row.archivedAt ? new Date(row.archivedAt) : null,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
    anamnesisQuestions: orgSettingsDoc?.defaultAnamnesisSchema?.length
      ? orgSettingsDoc.defaultAnamnesisSchema
      : DEFAULT_ANAMNESIS_SCHEMA,
    anamnesis: decryptedAnamnesis,
    activeIntakeToken: activeTokenRow
      ? {
          id: activeTokenRow.tokenId,
          expiresAt: new Date(activeTokenRow.expiresAt),
          createdAt: new Date(activeTokenRow.createdAt),
        }
      : null,
  };
}

export async function createPatient(
  ctx: TenantActorContext,
  input: PatientFormInput,
  store: MentalistyStore = getStore(),
): Promise<{ id: string }> {
  const patientId = crypto.randomUUID();
  const now = new Date().toISOString();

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

  const doc: PatientDoc = {
    id: patientId,
    organizationId: ctx.organizationId,
    primaryPsychologistId: ctx.userId,
    status: "ACTIVE",
    fullName: input.fullName,
    fullNameLower: input.fullName.toLowerCase(),
    socialName: input.socialName || null,
    socialNameLower: input.socialName ? input.socialName.toLowerCase() : null,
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
    lgpdConsentAt: null,
    lgpdConsentVersion: null,
    hasAnamnesis: false,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await store.setDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
    doc,
  );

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
    store,
  );

  return { id: patientId };
}

export async function updatePatient(
  ctx: TenantActorContext,
  patientId: string,
  input: PatientFormInput,
  store: MentalistyStore = getStore(),
): Promise<void> {
  assertValidPatientUuid(patientId);

  const existing = await store.getDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
  );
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

  await store.updateDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
    {
      fullName: input.fullName,
      fullNameLower: input.fullName.toLowerCase(),
      socialName: input.socialName || null,
      socialNameLower: input.socialName ? input.socialName.toLowerCase() : null,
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
      updatedAt: new Date().toISOString(),
    },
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
    store,
  );
}

/**
 * Safe status update & archiving (CFP Res. 01/2009: minimum 5-year retention).
 */
export async function updatePatientStatus(
  ctx: TenantActorContext,
  patientId: string,
  status: "ACTIVE" | "PAUSED" | "ARCHIVED",
  store: MentalistyStore = getStore(),
): Promise<void> {
  assertValidPatientUuid(patientId);

  const existing = await store.getDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
  );
  if (!existing) {
    throw new PatientNotFoundError();
  }

  const now = new Date().toISOString();
  await store.updateDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
    {
      status,
      archivedAt: status === "ARCHIVED" ? now : null,
      updatedAt: now,
    },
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
    store,
  );
}

export async function savePatientAnamnesisByPsychologist(
  ctx: TenantActorContext,
  patientId: string,
  answers: Record<string, string>,
  store: MentalistyStore = getStore(),
): Promise<void> {
  assertValidPatientUuid(patientId);

  const existing = await store.getDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
  );
  if (!existing) {
    throw new PatientNotFoundError();
  }

  const encrypted = encryptJson(answers, {
    organizationId: ctx.organizationId,
    entityType: "patient_anamnesis",
    entityId: patientId,
  });

  const now = new Date().toISOString();
  const prevAnamnesis = await store.getDoc<PatientAnamnesisDoc>(
    `organizations/${ctx.organizationId}/anamneses/${patientId}`,
  );

  await store.setDoc<PatientAnamnesisDoc>(
    `organizations/${ctx.organizationId}/anamneses/${patientId}`,
    {
      patientId,
      organizationId: ctx.organizationId,
      answersEnc: encrypted.ciphertext,
      keyVersion: encrypted.keyVersion,
      filledBy: prevAnamnesis?.filledBy ?? "PSYCHOLOGIST",
      submittedAt: prevAnamnesis?.submittedAt ?? now,
      updatedAt: now,
    },
  );

  await store.updateDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
    { hasAnamnesis: true, updatedAt: now },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "ANAMNESIS_UPDATED",
      resourceType: "patient_anamnesis",
      resourceId: patientId,
      metadata: {
        filledBy: "PSYCHOLOGIST",
        answeredFieldsCount: Object.keys(answers).length,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    store,
  );
}

// =============================================================================
// Public Intake Link & LGPD Anamnesis Flow
// =============================================================================

export async function createPatientIntakeToken(
  ctx: TenantActorContext,
  patientId: string,
  options?: { expiresInDays?: number },
  store: MentalistyStore = getStore(),
): Promise<{
  tokenId: string;
  rawToken: string;
  expiresAt: Date;
  patientName: string;
  phoneWhatsapp: string | null;
}> {
  assertValidPatientUuid(patientId);

  const patientDoc = await store.getDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
  );
  if (!patientDoc) {
    throw new PatientNotFoundError();
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const nowMs = now.getTime();
  const expiresInDays = options?.expiresInDays ?? 7;
  const expiresAt = new Date(nowMs + expiresInDays * 24 * 60 * 60 * 1000);

  // Expire any previous unused active tokens for this patient
  const existingTokens = await store.listCollection<IntakeTokenIndexDoc>(
    `organizations/${ctx.organizationId}/intake_tokens`,
  );
  for (const prev of existingTokens) {
    if (prev.patientId === patientId && !prev.usedAt && prev.expiresAtMs > nowMs) {
      const expiredPatch = { expiresAt: nowIso, expiresAtMs: nowMs };
      await Promise.all([
        store.updateDoc<IntakeTokenIndexDoc>(
          `organizations/${ctx.organizationId}/intake_tokens/${prev.tokenHash}`,
          expiredPatch,
        ),
        store.updateDoc<IntakeTokenIndexDoc>(
          `intake_token_index/${prev.tokenHash}`,
          expiredPatch,
        ),
      ]);
    }
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256Hex(rawToken);
  const tokenId = crypto.randomUUID();

  const tokenDoc: IntakeTokenIndexDoc = {
    tokenId,
    tokenHash,
    organizationId: ctx.organizationId,
    patientId,
    expiresAt: expiresAt.toISOString(),
    expiresAtMs: expiresAt.getTime(),
    usedAt: null,
    createdByUserId: ctx.userId,
    createdAt: nowIso,
  };

  await Promise.all([
    store.setDoc<IntakeTokenIndexDoc>(
      `intake_token_index/${tokenHash}`,
      tokenDoc,
    ),
    store.setDoc<IntakeTokenIndexDoc>(
      `organizations/${ctx.organizationId}/intake_tokens/${tokenHash}`,
      tokenDoc,
    ),
  ]);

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
    store,
  );

  return {
    tokenId,
    rawToken,
    expiresAt,
    patientName: patientDoc.socialName || patientDoc.fullName,
    phoneWhatsapp: patientDoc.phoneWhatsapp,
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
  store: MentalistyStore = getStore(),
): Promise<PublicIntakeValidationResult> {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
    return { state: "invalid" };
  }

  const tokenHash = sha256Hex(rawToken);
  const tokenDoc = await store.getDoc<IntakeTokenIndexDoc>(
    `intake_token_index/${tokenHash}`,
  );
  if (!tokenDoc) {
    return { state: "invalid" };
  }

  const orgDoc = await store.getDoc<OrganizationDoc>(
    `organizations/${tokenDoc.organizationId}`,
  );
  if (!orgDoc) {
    return { state: "invalid" };
  }

  if (tokenDoc.usedAt) {
    return { state: "used", organizationName: orgDoc.name };
  }

  if (tokenDoc.expiresAtMs <= Date.now()) {
    return { state: "expired" };
  }

  const [patientDoc, settingsDoc] = await Promise.all([
    store.getDoc<PatientDoc>(
      `organizations/${tokenDoc.organizationId}/patients/${tokenDoc.patientId}`,
    ),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${tokenDoc.organizationId}/settings/default`,
    ),
  ]);

  if (!patientDoc) {
    return { state: "invalid" };
  }

  const [psychUser, psychProfile] = await Promise.all([
    store.getDoc<UserDoc>(`users/${patientDoc.primaryPsychologistId}`),
    store.getDoc<PsychologistProfileDoc>(
      `psychologist_profiles/${patientDoc.primaryPsychologistId}`,
    ),
  ]);

  return {
    state: "valid",
    organizationName: orgDoc.name,
    psychologistName: psychUser?.name ?? "Psicólogo(a)",
    psychologistCrp: psychProfile?.crpNumber ?? null,
    expiresAt: new Date(tokenDoc.expiresAt),
    patientPrefill: {
      fullName: patientDoc.fullName,
      socialName: patientDoc.socialName ?? "",
      birthDate: patientDoc.birthDate ?? "",
      email: patientDoc.email ?? "",
      phoneWhatsapp: patientDoc.phoneWhatsapp ?? "",
      emergencyContactName: patientDoc.emergencyContactName ?? "",
      emergencyContactPhone: patientDoc.emergencyContactPhone ?? "",
      emergencyContactRelation: patientDoc.emergencyContactRelation ?? "",
      payerIsPatient: patientDoc.payerIsPatient,
      payerName: patientDoc.payerName ?? "",
    },
    anamnesisQuestions: settingsDoc?.defaultAnamnesisSchema?.length
      ? settingsDoc.defaultAnamnesisSchema
      : DEFAULT_ANAMNESIS_SCHEMA,
  };
}

export async function submitPublicIntake(
  rawToken: string,
  input: PublicIntakeSubmissionInput,
  meta: { ipAddress?: string | null; userAgent?: string | null },
  store: MentalistyStore = getStore(),
): Promise<{ organizationName: string }> {
  const tokenHash = sha256Hex(rawToken);
  const tokenDoc = await store.getDoc<IntakeTokenIndexDoc>(
    `intake_token_index/${tokenHash}`,
  );

  if (!tokenDoc) {
    throw new IntakeTokenError("INVALID", "Link de anamnese inválido.");
  }
  if (tokenDoc.usedAt) {
    throw new IntakeTokenError(
      "USED",
      "Este link já foi preenchido anteriormente.",
    );
  }
  if (tokenDoc.expiresAtMs <= Date.now()) {
    throw new IntakeTokenError(
      "EXPIRED",
      "Este link expirou. Solicite um novo link ao seu psicólogo.",
    );
  }

  const [orgDoc, patientDoc, settingsDoc] = await Promise.all([
    store.getDoc<OrganizationDoc>(`organizations/${tokenDoc.organizationId}`),
    store.getDoc<PatientDoc>(
      `organizations/${tokenDoc.organizationId}/patients/${tokenDoc.patientId}`,
    ),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${tokenDoc.organizationId}/settings/default`,
    ),
  ]);

  if (!orgDoc || !patientDoc) {
    throw new IntakeTokenError("INVALID", "Link de anamnese inválido.");
  }

  const questions = settingsDoc?.defaultAnamnesisSchema?.length
    ? settingsDoc.defaultAnamnesisSchema
    : DEFAULT_ANAMNESIS_SCHEMA;

  for (const question of questions) {
    if (question.required && !input.answers[question.id]?.trim()) {
      throw new Error(`Responda a pergunta obrigatória: "${question.label}"`);
    }
  }

  const nowIso = new Date().toISOString();

  // Atomically consume the single-use token (Firestore Transaction in production)
  const consumed = await store.runConditionalUpdate<IntakeTokenIndexDoc>(
    `intake_token_index/${tokenHash}`,
    (current) =>
      Boolean(current && !current.usedAt && current.expiresAtMs > Date.now()),
    (current) => ({
      ...current!,
      usedAt: nowIso,
    }),
  );

  if (!consumed) {
    throw new IntakeTokenError(
      "USED",
      "Este link já foi utilizado anteriormente.",
    );
  }

  await store.updateDoc<IntakeTokenIndexDoc>(
    `organizations/${tokenDoc.organizationId}/intake_tokens/${tokenHash}`,
    { usedAt: nowIso },
  );

  const cpfDigits = input.cpf ? normalizeDigits(input.cpf) : "";
  const cpfEnc =
    cpfDigits.length === 11
      ? encryptString(cpfDigits, {
          organizationId: tokenDoc.organizationId,
          entityType: "patient_cpf",
          entityId: tokenDoc.patientId,
        }).ciphertext
      : patientDoc.cpfEnc;

  let payerCpfEnc: string | null = patientDoc.payerCpfEnc;
  if (input.payerIsPatient) {
    payerCpfEnc = null;
  } else {
    const payerDigits = input.payerCpf ? normalizeDigits(input.payerCpf) : "";
    if (payerDigits.length === 11) {
      payerCpfEnc = encryptString(payerDigits, {
        organizationId: tokenDoc.organizationId,
        entityType: "patient_payer_cpf",
        entityId: tokenDoc.patientId,
      }).ciphertext;
    }
  }

  const encryptedAnswers = encryptJson(input.answers, {
    organizationId: tokenDoc.organizationId,
    entityType: "patient_anamnesis",
    entityId: tokenDoc.patientId,
  });

  await store.updateDoc<PatientDoc>(
    `organizations/${tokenDoc.organizationId}/patients/${tokenDoc.patientId}`,
    {
      fullName: input.fullName,
      fullNameLower: input.fullName.toLowerCase(),
      socialName: input.socialName || null,
      socialNameLower: input.socialName ? input.socialName.toLowerCase() : null,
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
      lgpdConsentAt: nowIso,
      lgpdConsentVersion: LGPD_CURRENT_CONSENT_VERSION,
      hasAnamnesis: true,
      updatedAt: nowIso,
    },
  );

  await store.setDoc<PatientAnamnesisDoc>(
    `organizations/${tokenDoc.organizationId}/anamneses/${tokenDoc.patientId}`,
    {
      patientId: tokenDoc.patientId,
      organizationId: tokenDoc.organizationId,
      answersEnc: encryptedAnswers.ciphertext,
      keyVersion: encryptedAnswers.keyVersion,
      filledBy: "PATIENT_LINK",
      submittedAt: nowIso,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: tokenDoc.organizationId,
      actorUserId: null,
      action: "INTAKE_SUBMITTED",
      resourceType: "patient_intake_token",
      resourceId: tokenDoc.tokenId,
      metadata: {
        patientId: tokenDoc.patientId,
        lgpdConsentVersion: LGPD_CURRENT_CONSENT_VERSION,
        answeredFieldsCount: Object.keys(input.answers).length,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    },
    store,
  );

  return { organizationName: orgDoc.name };
}

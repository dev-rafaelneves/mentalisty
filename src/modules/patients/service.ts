import { auditLog } from "@/lib/audit";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import {
  type AnamnesisQuestionItem,
  type AnamnesisTemplateDoc,
  type OrganizationDoc,
  type OrganizationSettingsDoc,
  type PatientAnamnesisDoc,
  type PatientDoc,
  type PsychologistProfileDoc,
  type PublicIntakeDoc,
  type UserDoc,
} from "@/lib/firebase/types";
import { createUuid, generateRandomToken } from "@/lib/id";
import {
  findAnamnesisTemplateById,
  pickDefaultAnamnesisTemplate,
  resolveOrganizationAnamnesisTemplates,
} from "@/modules/templates/presets";
import {
  formatCpf,
  normalizeDigits,
  parseBrlToCents,
  resolvePsychologistDisplayName,
} from "@/lib/validators";
import {
  isMinorFromBirthDate,
  LGPD_CURRENT_CONSENT_VERSION,
  type PatientFormInput,
  type PublicIntakeSubmissionInput,
} from "./validators";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TenantActorContext {
  userId: string;
  organizationId: string;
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
      if (
        filters?.status &&
        filters.status !== "ALL" &&
        row.status !== filters.status
      ) {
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
  anamnesisTemplates: AnamnesisTemplateDoc[];
  anamnesis: {
    templateId: string | null;
    templateName: string | null;
    questionsSnapshot: AnamnesisQuestionItem[] | null;
    answers: Record<string, string>;
    filledBy: "PATIENT_LINK" | "PSYCHOLOGIST";
    submittedAt: Date | null;
    updatedAt: Date;
  } | null;
  activeIntakeToken: {
    token: string;
    expiresAt: Date;
  } | null;
}

/**
 * Checks if the patient has a submitted `public_intakes/{token}` waiting to be imported
 * into the private `organizations/{orgId}` collections, imports it securely, and deletes
 * the temporary public document so no personal/clinical data lingers publicly.
 */
export async function syncSubmittedIntakeForPatient(
  ctx: TenantActorContext,
  patientDoc: PatientDoc,
  store: MentalistyStore = getStore(),
): Promise<PatientDoc> {
  if (!patientDoc.activeIntakeToken) return patientDoc;

  const intakeDoc = await store.getDoc<PublicIntakeDoc>(
    `public_intakes/${patientDoc.activeIntakeToken}`,
  );
  if (!intakeDoc || !intakeDoc.usedAt || !intakeDoc.submittedData) {
    return patientDoc;
  }

  const sub = intakeDoc.submittedData;
  const nowIso = new Date().toISOString();

  const updatedPatientPatch: Partial<PatientDoc> = {
    fullName: sub.fullName,
    fullNameLower: sub.fullName.toLowerCase(),
    socialName: sub.socialName ?? patientDoc.socialName,
    socialNameLower: (sub.socialName ?? patientDoc.socialName)
      ? (sub.socialName ?? patientDoc.socialName)!.toLowerCase()
      : null,
    birthDate: sub.birthDate ?? patientDoc.birthDate,
    cpfDigits: sub.cpfDigits ?? patientDoc.cpfDigits,
    email: sub.email ?? patientDoc.email,
    phoneWhatsapp: sub.phoneWhatsapp || patientDoc.phoneWhatsapp,
    emergencyContactName:
      sub.emergencyContactName ?? patientDoc.emergencyContactName,
    emergencyContactPhone:
      sub.emergencyContactPhone ?? patientDoc.emergencyContactPhone,
    emergencyContactRelation:
      sub.emergencyContactRelation ?? patientDoc.emergencyContactRelation,
    payerIsPatient: sub.payerIsPatient,
    payerName: sub.payerIsPatient
      ? null
      : (sub.payerName ?? patientDoc.payerName),
    payerCpfDigits: sub.payerIsPatient
      ? null
      : (sub.payerCpfDigits ?? patientDoc.payerCpfDigits),
    lgpdConsentAt: intakeDoc.usedAt,
    lgpdConsentVersion: intakeDoc.lgpdConsentVersion ?? LGPD_CURRENT_CONSENT_VERSION,
    legalGuardian: sub.legalGuardian ?? patientDoc.legalGuardian ?? null,
    hasAnamnesis: true,
    activeIntakeToken: null,
    activeIntakeExpiresAt: null,
    updatedAt: nowIso,
  };

  await store.updateDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientDoc.id}`,
    updatedPatientPatch,
  );

  await store.setDoc<PatientAnamnesisDoc>(
    `organizations/${ctx.organizationId}/anamneses/${patientDoc.id}`,
    {
      patientId: patientDoc.id,
      organizationId: ctx.organizationId,
      templateId: intakeDoc.templateId ?? null,
      templateName: intakeDoc.templateName ?? null,
      questionsSnapshot: intakeDoc.anamnesisQuestions,
      answers: sub.answers,
      legalGuardian: sub.legalGuardian ?? null,
      filledBy: "PATIENT_LINK",
      submittedAt: intakeDoc.usedAt,
      updatedAt: nowIso,
    },
  );

  // Clean up temporary public intake doc immediately after import
  await store.deleteDoc(`public_intakes/${patientDoc.activeIntakeToken}`);

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "INTAKE_SUBMITTED",
      resourceType: "patient_anamnesis",
      resourceId: patientDoc.id,
      metadata: {
        patientId: patientDoc.id,
        lgpdConsentVersion:
          intakeDoc.lgpdConsentVersion ?? LGPD_CURRENT_CONSENT_VERSION,
        answeredFieldsCount: Object.keys(sub.answers).length,
        hasLegalGuardianConsent: Boolean(sub.legalGuardian?.consentAccepted),
      },
    },
    store,
  );

  return {
    ...patientDoc,
    ...updatedPatientPatch,
  };
}

export async function getPatientById(
  ctx: TenantActorContext,
  patientId: string,
  options?: { auditAnamnesisRead?: boolean },
  store: MentalistyStore = getStore(),
): Promise<PatientDetail> {
  assertValidPatientUuid(patientId);

  let row = await store.getDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
  );
  if (!row || row.organizationId !== ctx.organizationId) {
    throw new PatientNotFoundError();
  }

  // Automatically import any completed public intake submission
  row = await syncSubmittedIntakeForPatient(ctx, row, store);

  const [orgSettingsDoc, anamnesisDoc] = await Promise.all([
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${ctx.organizationId}/settings/default`,
    ),
    store.getDoc<PatientAnamnesisDoc>(
      `organizations/${ctx.organizationId}/anamneses/${patientId}`,
    ),
  ]);

  if (anamnesisDoc && options?.auditAnamnesisRead) {
    await auditLog(
      {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "ANAMNESIS_VIEWED",
        resourceType: "patient_anamnesis",
        resourceId: row.id,
        metadata: { patientId: row.id },
      },
      store,
    );
  }

  const activeIntakeExpiresAt =
    row.activeIntakeToken &&
    row.activeIntakeExpiresAt &&
    new Date(row.activeIntakeExpiresAt).getTime() > Date.now()
      ? new Date(row.activeIntakeExpiresAt)
      : null;

  const orgTemplates = resolveOrganizationAnamnesisTemplates(orgSettingsDoc);
  const defaultTemplate = pickDefaultAnamnesisTemplate(orgTemplates);
  // Historical CFP integrity: prefer the patient's own questionsSnapshot when already filled
  const resolvedAnamnesisQuestions =
    anamnesisDoc?.questionsSnapshot && anamnesisDoc.questionsSnapshot.length > 0
      ? anamnesisDoc.questionsSnapshot
      : defaultTemplate.questions;

  return {
    id: row.id,
    organizationId: row.organizationId,
    status: row.status,
    fullName: row.fullName,
    socialName: row.socialName,
    birthDate: row.birthDate,
    cpfMasked: row.cpfDigits ? maskCpf(row.cpfDigits) : null,
    hasCpf: Boolean(row.cpfDigits),
    email: row.email,
    phoneWhatsapp: row.phoneWhatsapp,
    emergencyContactName: row.emergencyContactName,
    emergencyContactPhone: row.emergencyContactPhone,
    emergencyContactRelation: row.emergencyContactRelation,
    payerIsPatient: row.payerIsPatient,
    payerName: row.payerName,
    payerCpfMasked: row.payerCpfDigits ? maskCpf(row.payerCpfDigits) : null,
    hasPayerCpf: Boolean(row.payerCpfDigits),
    billingMode: row.billingMode,
    defaultSessionPriceCents: row.defaultSessionPriceCents,
    defaultModality: row.defaultModality,
    telehealthUrl: row.telehealthUrl,
    lgpdConsentAt: row.lgpdConsentAt ? new Date(row.lgpdConsentAt) : null,
    lgpdConsentVersion: row.lgpdConsentVersion,
    archivedAt: row.archivedAt ? new Date(row.archivedAt) : null,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
    anamnesisQuestions: resolvedAnamnesisQuestions,
    anamnesisTemplates: orgTemplates,
    anamnesis: anamnesisDoc
      ? {
          templateId: anamnesisDoc.templateId ?? null,
          templateName: anamnesisDoc.templateName ?? null,
          questionsSnapshot: anamnesisDoc.questionsSnapshot ?? null,
          answers: anamnesisDoc.answers,
          filledBy: anamnesisDoc.filledBy,
          submittedAt: anamnesisDoc.submittedAt
            ? new Date(anamnesisDoc.submittedAt)
            : null,
          updatedAt: new Date(anamnesisDoc.updatedAt),
        }
      : null,
    activeIntakeToken:
      row.activeIntakeToken && activeIntakeExpiresAt
        ? {
            token: row.activeIntakeToken,
            expiresAt: activeIntakeExpiresAt,
          }
        : null,
  };
}

export async function createPatient(
  ctx: TenantActorContext,
  input: PatientFormInput,
  store: MentalistyStore = getStore(),
): Promise<{ id: string }> {
  const patientId = createUuid();
  const now = new Date().toISOString();

  const cpfRaw = input.cpf ? normalizeDigits(input.cpf) : "";
  const cpfDigits = cpfRaw.length === 11 ? cpfRaw : null;

  const payerCpfRaw =
    !input.payerIsPatient && input.payerCpf
      ? normalizeDigits(input.payerCpf)
      : "";
  const payerCpfDigits = payerCpfRaw.length === 11 ? payerCpfRaw : null;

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
    cpfDigits,
    email: input.email || null,
    phoneWhatsapp: input.phoneWhatsapp || null,
    emergencyContactName: input.emergencyContactName || null,
    emergencyContactPhone: input.emergencyContactPhone || null,
    emergencyContactRelation: input.emergencyContactRelation || null,
    payerIsPatient: input.payerIsPatient,
    payerName: input.payerIsPatient ? null : input.payerName || null,
    payerCpfDigits,
    billingMode: input.billingMode,
    defaultSessionPriceCents: customPriceCents,
    defaultModality: input.defaultModality,
    telehealthUrl: input.telehealthUrl || null,
    lgpdConsentAt: null,
    lgpdConsentVersion: null,
    hasAnamnesis: false,
    activeIntakeToken: null,
    activeIntakeExpiresAt: null,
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
        hasCpf: Boolean(cpfDigits),
      },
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

  const cpfRaw = input.cpf ? normalizeDigits(input.cpf) : "";
  const cpfDigits = cpfRaw.length === 11 ? cpfRaw : existing.cpfDigits;

  let payerCpfDigits = existing.payerCpfDigits;
  if (input.payerIsPatient) {
    payerCpfDigits = null;
  } else {
    const payerRaw = input.payerCpf ? normalizeDigits(input.payerCpf) : "";
    if (payerRaw.length === 11) payerCpfDigits = payerRaw;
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
      cpfDigits,
      email: input.email || null,
      phoneWhatsapp: input.phoneWhatsapp || null,
      emergencyContactName: input.emergencyContactName || null,
      emergencyContactPhone: input.emergencyContactPhone || null,
      emergencyContactRelation: input.emergencyContactRelation || null,
      payerIsPatient: input.payerIsPatient,
      payerName: input.payerIsPatient ? null : input.payerName || null,
      payerCpfDigits,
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
    },
    store,
  );
}

export async function savePatientAnamnesisByPsychologist(
  ctx: TenantActorContext,
  patientId: string,
  answers: Record<string, string>,
  storeOrOptions:
    | MentalistyStore
    | {
        templateId?: string | null;
        templateName?: string | null;
        questionsSnapshot?: AnamnesisQuestionItem[];
      } = getStore(),
  explicitStore?: MentalistyStore,
): Promise<void> {
  const isStore =
    typeof (storeOrOptions as MentalistyStore)?.getDoc === "function";
  const store = isStore
    ? (storeOrOptions as MentalistyStore)
    : (explicitStore ?? getStore());
  const options = isStore
    ? undefined
    : (storeOrOptions as {
        templateId?: string | null;
        templateName?: string | null;
        questionsSnapshot?: AnamnesisQuestionItem[];
      });

  assertValidPatientUuid(patientId);

  const existing = await store.getDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
  );
  if (!existing) {
    throw new PatientNotFoundError();
  }

  const now = new Date().toISOString();
  const [prevAnamnesis, settingsDoc] = await Promise.all([
    store.getDoc<PatientAnamnesisDoc>(
      `organizations/${ctx.organizationId}/anamneses/${patientId}`,
    ),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${ctx.organizationId}/settings/default`,
    ),
  ]);

  const orgTemplates = resolveOrganizationAnamnesisTemplates(settingsDoc);
  const chosenTemplate = options?.templateId
    ? findAnamnesisTemplateById(orgTemplates, options.templateId)
    : pickDefaultAnamnesisTemplate(orgTemplates);

  const snapshot =
    options?.questionsSnapshot && options.questionsSnapshot.length > 0
      ? options.questionsSnapshot
      : prevAnamnesis?.questionsSnapshot &&
          prevAnamnesis.questionsSnapshot.length > 0 &&
          !options?.templateId
        ? prevAnamnesis.questionsSnapshot
        : chosenTemplate.questions;

  const templateId =
    options?.templateId ?? prevAnamnesis?.templateId ?? chosenTemplate.id;
  const templateName =
    options?.templateName ?? prevAnamnesis?.templateName ?? chosenTemplate.name;

  await store.setDoc<PatientAnamnesisDoc>(
    `organizations/${ctx.organizationId}/anamneses/${patientId}`,
    {
      patientId,
      organizationId: ctx.organizationId,
      templateId,
      templateName,
      questionsSnapshot: snapshot,
      answers,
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
    },
    store,
  );
}

// =============================================================================
// Public Single-Use LGPD Intake Link (100% Spark via `public_intakes/{token}`)
// =============================================================================

export async function createPatientIntakeToken(
  ctx: TenantActorContext,
  patientId: string,
  options?: {
    expiresInDays?: number;
    templateId?: string | null;
    linkedContractToken?: string | null;
  },
  store: MentalistyStore = getStore(),
): Promise<{
  rawToken: string;
  expiresAt: Date;
  patientName: string;
  phoneWhatsapp: string | null;
  templateId: string;
  templateName: string;
}> {
  assertValidPatientUuid(patientId);

  const patientDoc = await store.getDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
  );
  if (!patientDoc) {
    throw new PatientNotFoundError();
  }

  // Delete previous unsubmitted token if one exists
  if (patientDoc.activeIntakeToken) {
    await store
      .deleteDoc(`public_intakes/${patientDoc.activeIntakeToken}`)
      .catch(() => {});
  }

  const [orgDoc, settingsDoc, psychUser, psychProfile] = await Promise.all([
    store.getDoc<OrganizationDoc>(`organizations/${ctx.organizationId}`),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${ctx.organizationId}/settings/default`,
    ),
    store.getDoc<UserDoc>(`users/${patientDoc.primaryPsychologistId}`),
    store.getDoc<PsychologistProfileDoc>(
      `psychologist_profiles/${patientDoc.primaryPsychologistId}`,
    ),
  ]);

  const now = new Date();
  const nowIso = now.toISOString();
  const expiresInDays = options?.expiresInDays ?? 7;
  const expiresAt = new Date(
    now.getTime() + expiresInDays * 24 * 60 * 60 * 1000,
  );
  const rawToken = generateRandomToken(32);

  // Store only safe prefill metadata — never expose CPF or existing clinical data
  const resolvedPsychologistName = resolvePsychologistDisplayName({
    userName: psychUser?.name,
    userEmail: psychUser?.email,
    pixRecipientName: settingsDoc?.pixRecipientName,
    organizationName: orgDoc?.name,
  });

  const orgTemplates = resolveOrganizationAnamnesisTemplates(settingsDoc);
  const selectedTemplate = findAnamnesisTemplateById(
    orgTemplates,
    options?.templateId,
  );

  // LGPD Art. 6º III (Minimização): expose ONLY first name for greeting in unauthenticated link.
  // Never expose full name, phone, email, birthDate, CPF, emergency contact, or payer data publicly.
  const displayFirstName =
    (patientDoc.socialName || patientDoc.fullName).trim().split(/\s+/)[0] || "";

  const publicDoc: PublicIntakeDoc = {
    token: rawToken,
    organizationId: ctx.organizationId,
    organizationName: orgDoc?.name ?? "Consultório",
    psychologistName: resolvedPsychologistName,
    psychologistCrp: psychProfile?.crpNumber ?? null,
    patientId,
    patientPrefill: {
      displayFirstName,
      fullName: "",
      socialName: "",
      birthDate: "",
      email: "",
      phoneWhatsapp: "",
      emergencyContactName: "",
      emergencyContactPhone: "",
      emergencyContactRelation: "",
      payerIsPatient: true,
      payerName: "",
    },
    templateId: selectedTemplate.id,
    templateName: selectedTemplate.name,
    anamnesisQuestions: selectedTemplate.questions,
    linkedContractToken: options?.linkedContractToken ?? null,
    expiresAt: expiresAt.toISOString(),
    expiresAtMs: expiresAt.getTime(),
    usedAt: null,
    lgpdConsentAccepted: false,
    lgpdConsentVersion: null,
    submittedData: null,
    createdAt: nowIso,
  };

  await store.setDoc<PublicIntakeDoc>(`public_intakes/${rawToken}`, publicDoc);
  await store.updateDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${patientId}`,
    {
      activeIntakeToken: rawToken,
      activeIntakeExpiresAt: expiresAt.toISOString(),
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "INTAKE_TOKEN_CREATED",
      resourceType: "patient_intake_token",
      resourceId: patientId,
      metadata: {
        patientId,
        expiresInDays,
      },
    },
    store,
  );

  return {
    rawToken,
    expiresAt,
    patientName: patientDoc.socialName || patientDoc.fullName,
    phoneWhatsapp: patientDoc.phoneWhatsapp,
    templateId: selectedTemplate.id,
    templateName: selectedTemplate.name,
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
      templateName: string | null;
      linkedContractToken: string | null;
      expiresAt: Date;
      patientPrefill: PublicIntakeDoc["patientPrefill"];
      anamnesisQuestions: AnamnesisQuestionItem[];
    };

export async function validatePublicIntakeToken(
  rawToken: string,
  store: MentalistyStore = getStore(),
): Promise<PublicIntakeValidationResult> {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
    return { state: "invalid" };
  }

  let doc: PublicIntakeDoc | null = null;
  try {
    doc = await store.getDoc<PublicIntakeDoc>(`public_intakes/${rawToken}`);
  } catch {
    // Firestore Rules reject reading expired or already-used public intake docs for anonymous users
    return { state: "expired" };
  }

  if (!doc) {
    return { state: "invalid" };
  }
  if (doc.usedAt) {
    return { state: "used", organizationName: doc.organizationName };
  }
  if (doc.expiresAtMs <= Date.now()) {
    return { state: "expired" };
  }

  return {
    state: "valid",
    organizationName: doc.organizationName,
    psychologistName: resolvePsychologistDisplayName({
      userName: doc.psychologistName,
      organizationName: doc.organizationName,
    }),
    psychologistCrp: doc.psychologistCrp,
    templateName: doc.templateName ?? null,
    linkedContractToken: doc.linkedContractToken ?? null,
    expiresAt: new Date(doc.expiresAt),
    patientPrefill: doc.patientPrefill,
    anamnesisQuestions: doc.anamnesisQuestions,
  };
}

export async function submitPublicIntake(
  rawToken: string,
  input: PublicIntakeSubmissionInput,
  store: MentalistyStore = getStore(),
): Promise<{ organizationName: string }> {
  let doc: PublicIntakeDoc | null = null;
  try {
    doc = await store.getDoc<PublicIntakeDoc>(`public_intakes/${rawToken}`);
  } catch {
    throw new IntakeTokenError(
      "EXPIRED",
      "Este link expirou ou já foi preenchido. Solicite um novo link ao seu psicólogo.",
    );
  }

  if (!doc) {
    throw new IntakeTokenError("INVALID", "Link de anamnese inválido.");
  }
  if (doc.usedAt) {
    throw new IntakeTokenError(
      "USED",
      "Este link já foi preenchido anteriormente.",
    );
  }
  if (doc.expiresAtMs <= Date.now()) {
    throw new IntakeTokenError(
      "EXPIRED",
      "Este link expirou. Solicite um novo link ao seu psicólogo.",
    );
  }

  for (const question of doc.anamnesisQuestions) {
    if (question.required && !input.answers[question.id]?.trim()) {
      throw new Error(`Responda a pergunta obrigatória: "${question.label}"`);
    }
  }

  const cpfRaw = input.cpf ? normalizeDigits(input.cpf) : "";
  const payerCpfRaw =
    !input.payerIsPatient && input.payerCpf
      ? normalizeDigits(input.payerCpf)
      : "";
  const guardianCpfRaw = input.legalGuardianCpf
    ? normalizeDigits(input.legalGuardianCpf)
    : "";
  const minor = isMinorFromBirthDate(input.birthDate);
  const legalGuardian = minor
    ? {
        fullName: (input.legalGuardianName ?? "").trim(),
        relation: (input.legalGuardianRelation ?? "").trim(),
        cpfDigits: guardianCpfRaw.length === 11 ? guardianCpfRaw : null,
        consentAccepted: Boolean(input.legalGuardianConsentAccepted),
      }
    : null;

  const nowIso = new Date().toISOString();

  // Single-use update enforced directly by Firestore Security Rules
  await store.updateDoc<PublicIntakeDoc>(`public_intakes/${rawToken}`, {
    usedAt: nowIso,
    lgpdConsentAccepted: true,
    lgpdConsentVersion: LGPD_CURRENT_CONSENT_VERSION,
    submittedData: {
      fullName: input.fullName,
      socialName: input.socialName || null,
      birthDate: input.birthDate || null,
      cpfDigits: cpfRaw.length === 11 ? cpfRaw : null,
      email: input.email || null,
      phoneWhatsapp: input.phoneWhatsapp,
      emergencyContactName: input.emergencyContactName || null,
      emergencyContactPhone: input.emergencyContactPhone || null,
      emergencyContactRelation: input.emergencyContactRelation || null,
      payerIsPatient: input.payerIsPatient,
      payerName: input.payerIsPatient ? null : input.payerName || null,
      payerCpfDigits: payerCpfRaw.length === 11 ? payerCpfRaw : null,
      answers: input.answers,
      legalGuardian,
    },
  });

  return { organizationName: doc.organizationName };
}

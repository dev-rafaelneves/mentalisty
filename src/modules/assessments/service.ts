import { auditLog } from "@/lib/audit";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  ClinicalAssessmentDoc,
  ClinicalScaleCode,
  OrganizationDoc,
  OrganizationSettingsDoc,
  PatientDoc,
  PsychologistProfileDoc,
  PublicAssessmentDoc,
  UserDoc,
} from "@/lib/firebase/types";
import { createUuid, generateRandomToken } from "@/lib/id";
import { resolvePsychologistDisplayName } from "@/lib/validators";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
} from "@/modules/scheduling/date-utils";
import { CLINICAL_SCALES_CATALOG, scoreClinicalScale } from "./catalog";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export interface AssessmentActorContext {
  userId: string;
  organizationId: string;
}

export class AssessmentNotFoundError extends Error {
  constructor(message = "Aplicação de escala clínica não encontrada.") {
    super(message);
    this.name = "AssessmentNotFoundError";
  }
}

export class AssessmentTokenError extends Error {
  readonly code: "INVALID" | "EXPIRED" | "SUBMITTED";
  constructor(code: "INVALID" | "EXPIRED" | "SUBMITTED", message: string) {
    super(message);
    this.name = "AssessmentTokenError";
    this.code = code;
  }
}

async function assertPatientInOrg(
  organizationId: string,
  patientId: string,
  store: MentalistyStore,
): Promise<PatientDoc> {
  if (!UUID_REGEX.test(patientId)) {
    throw new AssessmentNotFoundError("Paciente não encontrado neste consultório.");
  }
  const patient = await store.getDoc<PatientDoc>(
    `organizations/${organizationId}/patients/${patientId}`,
  );
  if (!patient || patient.organizationId !== organizationId) {
    throw new AssessmentNotFoundError("Paciente não encontrado neste consultório.");
  }
  return patient;
}

export async function createInSessionAssessment(
  ctx: AssessmentActorContext,
  input: {
    patientId: string;
    scaleCode: ClinicalScaleCode;
    appliedDate?: string;
    sessionId?: string | null;
    answers: Record<string, number>;
  },
  store: MentalistyStore = getStore(),
): Promise<ClinicalAssessmentDoc> {
  await assertPatientInOrg(ctx.organizationId, input.patientId, store);

  const def = CLINICAL_SCALES_CATALOG[input.scaleCode];
  if (!def) {
    throw new Error("Escala clínica inválida.");
  }

  const scored = scoreClinicalScale(input.scaleCode, input.answers);
  const id = createUuid();
  const nowIso = new Date().toISOString();
  const appliedDate =
    input.appliedDate && DATE_KEY_REGEX.test(input.appliedDate)
      ? input.appliedDate
      : formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE);

  const doc: ClinicalAssessmentDoc = {
    id,
    organizationId: ctx.organizationId,
    patientId: input.patientId,
    authorUserId: ctx.userId,
    sessionId: input.sessionId ?? null,
    scaleCode: def.code,
    scaleName: def.name,
    status: "COMPLETED",
    source: "IN_SESSION",
    appliedDate,
    publicToken: null,
    expiresAt: null,
    answers: { ...input.answers },
    totalScore: scored.totalScore,
    maxScore: scored.maxScore,
    severityLabel: scored.severityLabel,
    severityTone: scored.severityTone,
    subscales: scored.subscales,
    riskAlertTriggered: scored.riskAlertTriggered,
    riskAlertNote: scored.riskAlertNote,
    submittedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await store.setDoc<ClinicalAssessmentDoc>(
    `organizations/${ctx.organizationId}/clinical_assessments/${id}`,
    doc,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "ASSESSMENT_CREATED",
      resourceType: "clinical_assessment",
      resourceId: id,
      metadata: {
        patientId: input.patientId,
        scaleCode: def.code,
        source: "IN_SESSION",
        totalScore: scored.totalScore,
        riskAlertTriggered: scored.riskAlertTriggered,
      },
    },
    store,
  );

  return doc;
}

export async function createPublicAssessmentLink(
  ctx: AssessmentActorContext,
  input: {
    patientId: string;
    scaleCode: ClinicalScaleCode;
    expiresInDays?: number;
  },
  store: MentalistyStore = getStore(),
): Promise<{
  assessment: ClinicalAssessmentDoc;
  rawToken: string;
  expiresAt: Date;
}> {
  const patientDoc = await assertPatientInOrg(
    ctx.organizationId,
    input.patientId,
    store,
  );
  const def = CLINICAL_SCALES_CATALOG[input.scaleCode];
  if (!def) {
    throw new Error("Escala clínica inválida.");
  }

  const [orgDoc, settingsDoc, userDoc, profileDoc] = await Promise.all([
    store.getDoc<OrganizationDoc>(`organizations/${ctx.organizationId}`),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${ctx.organizationId}/settings/default`,
    ),
    store.getDoc<UserDoc>(`users/${ctx.userId}`),
    store.getDoc<PsychologistProfileDoc>(`psychologist_profiles/${ctx.userId}`),
  ]);

  const organizationName = orgDoc?.name ?? "Consultório de Psicologia";
  const psychologistName = resolvePsychologistDisplayName({
    userName: userDoc?.name,
    userEmail: userDoc?.email,
    pixRecipientName: settingsDoc?.pixRecipientName,
    organizationName,
  });

  const now = new Date();
  const nowIso = now.toISOString();
  const expiresInDays = input.expiresInDays ?? 7;
  const expiresAt = new Date(
    now.getTime() + expiresInDays * 24 * 60 * 60 * 1000,
  );
  const id = createUuid();
  const rawToken = generateRandomToken(32);
  const appliedDate = formatDateKeyInTz(now, DEFAULT_TIMEZONE);
  const patientFirstName =
    (patientDoc.socialName || patientDoc.fullName).split(/\s+/)[0] ||
    "Paciente";

  const assessmentDoc: ClinicalAssessmentDoc = {
    id,
    organizationId: ctx.organizationId,
    patientId: input.patientId,
    authorUserId: ctx.userId,
    sessionId: null,
    scaleCode: def.code,
    scaleName: def.name,
    status: "PENDING_PATIENT",
    source: "PATIENT_LINK",
    appliedDate,
    publicToken: rawToken,
    expiresAt: expiresAt.toISOString(),
    answers: null,
    totalScore: null,
    maxScore: def.maxScore,
    severityLabel: null,
    severityTone: null,
    subscales: [],
    riskAlertTriggered: false,
    riskAlertNote: null,
    submittedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const publicDoc: PublicAssessmentDoc = {
    token: rawToken,
    assessmentId: id,
    organizationId: ctx.organizationId,
    organizationName,
    psychologistName,
    psychologistCrp: profileDoc?.crpNumber ?? null,
    patientId: input.patientId,
    patientFirstName,
    scaleCode: def.code,
    scaleName: def.name,
    expiresAt: expiresAt.toISOString(),
    expiresAtMs: expiresAt.getTime(),
    submittedAt: null,
    answers: null,
    createdAt: nowIso,
  };

  await Promise.all([
    store.setDoc<ClinicalAssessmentDoc>(
      `organizations/${ctx.organizationId}/clinical_assessments/${id}`,
      assessmentDoc,
    ),
    store.setDoc<PublicAssessmentDoc>(
      `public_assessments/${rawToken}`,
      publicDoc,
    ),
  ]);

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "ASSESSMENT_LINK_CREATED",
      resourceType: "clinical_assessment",
      resourceId: id,
      metadata: {
        patientId: input.patientId,
        scaleCode: def.code,
        expiresInDays,
      },
    },
    store,
  );

  return { assessment: assessmentDoc, rawToken, expiresAt };
}

export type PublicAssessmentValidationResult =
  | { state: "invalid" }
  | { state: "expired" }
  | { state: "submitted"; organizationName: string }
  | {
      state: "valid";
      organizationName: string;
      psychologistName: string;
      psychologistCrp: string | null;
      patientFirstName: string;
      scaleCode: ClinicalScaleCode;
      scaleName: string;
      expiresAt: Date;
    };

export async function validatePublicAssessmentToken(
  rawToken: string,
  store: MentalistyStore = getStore(),
): Promise<PublicAssessmentValidationResult> {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
    return { state: "invalid" };
  }

  let doc: PublicAssessmentDoc | null = null;
  try {
    doc = await store.getDoc<PublicAssessmentDoc>(
      `public_assessments/${rawToken}`,
    );
  } catch {
    return { state: "expired" };
  }

  if (!doc) return { state: "invalid" };
  if (doc.submittedAt) {
    return { state: "submitted", organizationName: doc.organizationName };
  }
  if (doc.expiresAtMs <= Date.now()) {
    return { state: "expired" };
  }

  return {
    state: "valid",
    organizationName: doc.organizationName,
    psychologistName: doc.psychologistName,
    psychologistCrp: doc.psychologistCrp,
    patientFirstName: doc.patientFirstName,
    scaleCode: doc.scaleCode,
    scaleName: doc.scaleName,
    expiresAt: new Date(doc.expiresAt),
  };
}

export async function submitPublicAssessment(
  rawToken: string,
  answers: Record<string, number>,
  store: MentalistyStore = getStore(),
): Promise<{
  organizationName: string;
  showSupportBanner: boolean;
}> {
  let doc: PublicAssessmentDoc | null = null;
  try {
    doc = await store.getDoc<PublicAssessmentDoc>(
      `public_assessments/${rawToken}`,
    );
  } catch {
    throw new AssessmentTokenError(
      "EXPIRED",
      "Este link expirou ou já foi respondido. Peça um novo link ao seu psicólogo.",
    );
  }

  if (!doc) {
    throw new AssessmentTokenError("INVALID", "Link de escala inválido.");
  }
  if (doc.submittedAt) {
    throw new AssessmentTokenError(
      "SUBMITTED",
      "Este questionário já foi enviado anteriormente.",
    );
  }
  if (doc.expiresAtMs <= Date.now()) {
    throw new AssessmentTokenError(
      "EXPIRED",
      "Este link expirou. Peça um novo link ao seu psicólogo.",
    );
  }

  // Validate all answers strictly before single-use submission
  const scored = scoreClinicalScale(doc.scaleCode, answers);
  const submittedAt = new Date().toISOString();

  await store.updateDoc<PublicAssessmentDoc>(`public_assessments/${rawToken}`, {
    submittedAt,
    answers: { ...answers },
  });

  // Never expose diagnostic score to patient; show supportive CVV 188 info if PHQ-9 item 9 > 0
  return {
    organizationName: doc.organizationName,
    showSupportBanner: scored.riskAlertTriggered,
  };
}

/**
 * Lists patient clinical assessments and automatically imports any submitted
 * `public_assessments/{token}` into the private tenant collection (100% Spark).
 */
export async function listPatientAssessments(
  ctx: AssessmentActorContext,
  patientId: string,
  store: MentalistyStore = getStore(),
): Promise<ClinicalAssessmentDoc[]> {
  await assertPatientInOrg(ctx.organizationId, patientId, store);

  const rows = await store.listCollection<ClinicalAssessmentDoc>(
    `organizations/${ctx.organizationId}/clinical_assessments`,
    [{ field: "patientId", value: patientId }],
  );

  const reconciled: ClinicalAssessmentDoc[] = [];

  for (const row of rows) {
    if (row.status === "PENDING_PATIENT" && row.publicToken) {
      const pubDoc = await store
        .getDoc<PublicAssessmentDoc>(`public_assessments/${row.publicToken}`)
        .catch(() => null);

      if (pubDoc && pubDoc.submittedAt && pubDoc.answers) {
        const scored = scoreClinicalScale(row.scaleCode, pubDoc.answers);
        const nowIso = new Date().toISOString();
        const appliedDate = formatDateKeyInTz(
          new Date(pubDoc.submittedAt),
          DEFAULT_TIMEZONE,
        );

        const updated: ClinicalAssessmentDoc = {
          ...row,
          status: "COMPLETED",
          publicToken: null,
          appliedDate,
          answers: pubDoc.answers,
          totalScore: scored.totalScore,
          maxScore: scored.maxScore,
          severityLabel: scored.severityLabel,
          severityTone: scored.severityTone,
          subscales: scored.subscales,
          riskAlertTriggered: scored.riskAlertTriggered,
          riskAlertNote: scored.riskAlertNote,
          submittedAt: pubDoc.submittedAt,
          updatedAt: nowIso,
        };

        await store.updateDoc<ClinicalAssessmentDoc>(
          `organizations/${ctx.organizationId}/clinical_assessments/${row.id}`,
          {
            status: "COMPLETED",
            publicToken: null,
            appliedDate,
            answers: updated.answers,
            totalScore: updated.totalScore,
            maxScore: updated.maxScore,
            severityLabel: updated.severityLabel,
            severityTone: updated.severityTone,
            subscales: updated.subscales,
            riskAlertTriggered: updated.riskAlertTriggered,
            riskAlertNote: updated.riskAlertNote,
            submittedAt: updated.submittedAt,
            updatedAt: nowIso,
          },
        );

        await store
          .deleteDoc(`public_assessments/${row.publicToken}`)
          .catch(() => {});

        await auditLog(
          {
            organizationId: ctx.organizationId,
            actorUserId: ctx.userId,
            action: "ASSESSMENT_SUBMITTED",
            resourceType: "clinical_assessment",
            resourceId: row.id,
            metadata: {
              patientId,
              scaleCode: row.scaleCode,
              totalScore: scored.totalScore,
              riskAlertTriggered: scored.riskAlertTriggered,
            },
          },
          store,
        );

        reconciled.push(updated);
        continue;
      }
    }

    reconciled.push(row);
  }

  return reconciled.sort((a, b) => {
    if (a.appliedDate !== b.appliedDate) {
      return b.appliedDate.localeCompare(a.appliedDate);
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

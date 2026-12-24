import { z } from "zod";
import { auditLog } from "@/lib/audit";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  CfpDocumentDoc,
  CfpDocumentType,
  OrganizationDoc,
  OrganizationSettingsDoc,
  PatientDoc,
  PsychologistProfileDoc,
  UserDoc,
} from "@/lib/firebase/types";
import { createUuid, sha256Hex } from "@/lib/id";
import { resolvePsychologistDisplayName } from "@/lib/validators";
import {
  ClinicalRecordNotFoundError,
  InvalidClinicalOperationError,
  type ClinicalActorContext,
} from "./service";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class CfpDocumentLockedError extends Error {
  constructor(
    message = "Este documento CFP já foi finalizado e está travado (imutável conforme Res. CFP nº 06/2019). Crie um novo documento caso precise emitir nova versão.",
  ) {
    super(message);
    this.name = "CfpDocumentLockedError";
  }
}

export const CFP_DOCUMENT_TYPE_META: Record<
  CfpDocumentType,
  {
    label: string;
    shortLabel: string;
    articleRef: string;
    codePrefix: string;
    defaultTitle: string;
    description: string;
  }
> = {
  PSYCHOLOGICAL_CERTIFICATE: {
    label: "Atestado Psicológico",
    shortLabel: "Atestado (Art. 10)",
    articleRef: "Res. CFP nº 06/2019 · Art. 10",
    codePrefix: "ATE",
    defaultTitle: "Atestado Psicológico",
    description:
      "Certifica determinada situação ou estado psicológico resultante de avaliação psicológica (justificativa de faltas, impedimentos ou aptidão).",
  },
  PSYCHOLOGICAL_REPORT: {
    label: "Relatório Psicológico",
    shortLabel: "Relatório (Art. 11)",
    articleRef: "Res. CFP nº 06/2019 · Art. 11",
    codePrefix: "REL",
    defaultTitle: "Relatório Psicológico",
    description:
      "Documento descritivo estruturado em 5 itens obrigatórios: Identificação, Descrição da Demanda, Procedimento, Análise e Conclusão.",
  },
  PSYCHOLOGICAL_ASSESSMENT_REPORT: {
    label: "Laudo Psicológico",
    shortLabel: "Laudo (Art. 13)",
    articleRef: "Res. CFP nº 06/2019 · Art. 13",
    codePrefix: "LAU",
    defaultTitle: "Laudo Psicológico",
    description:
      "Resultado de processo de avaliação psicológica em 6 itens obrigatórios: Identificação, Descrição da Demanda, Procedimento, Análise, Conclusão e Referências.",
  },
  PSYCHOLOGICAL_OPINION: {
    label: "Parecer Psicológico",
    shortLabel: "Parecer (Art. 14)",
    articleRef: "Res. CFP nº 06/2019 · Art. 14",
    codePrefix: "PAR",
    defaultTitle: "Parecer Psicológico",
    description:
      "Pronunciamento técnico sobre questão focal ou documento psicológico em 5 itens obrigatórios: Identificação, Descrição da Demanda/Questão Focal, Análise, Conclusão e Referências.",
  },
};

export const saveCfpDocumentSchema = z.object({
  patientId: z.string().uuid("Paciente inválido."),
  type: z.enum([
    "PSYCHOLOGICAL_CERTIFICATE",
    "PSYCHOLOGICAL_REPORT",
    "PSYCHOLOGICAL_ASSESSMENT_REPORT",
    "PSYCHOLOGICAL_OPINION",
  ]),
  issueDate: z
    .string()
    .regex(DATE_KEY_REGEX, "Informe uma data de emissão válida."),
  title: z
    .string()
    .trim()
    .min(3, "Informe um título para o documento.")
    .max(140, "Máximo de 140 caracteres."),
  requester: z
    .string()
    .trim()
    .max(180, "Máximo de 180 caracteres.")
    .default(""),
  purpose: z
    .string()
    .trim()
    .max(280, "Máximo de 280 caracteres.")
    .default(""),
  // Art. 10
  certificateStatement: z.string().trim().max(8000).optional().or(z.literal("")),
  cidCode: z.string().trim().max(40).optional().or(z.literal("")),
  leaveDays: z
    .number()
    .int()
    .min(1, "Informe ao menos 1 dia.")
    .max(365, "Máximo de 365 dias.")
    .nullable()
    .optional(),
  validityNote: z.string().trim().max(400).optional().or(z.literal("")),
  // Art. 11
  reportDemandDescription: z
    .string()
    .trim()
    .max(8000)
    .optional()
    .or(z.literal("")),
  reportProcedure: z.string().trim().max(8000).optional().or(z.literal("")),
  reportAnalysis: z.string().trim().max(12000).optional().or(z.literal("")),
  reportConclusion: z.string().trim().max(8000).optional().or(z.literal("")),
  reportReferences: z.string().trim().max(6000).optional().or(z.literal("")),
});

export type SaveCfpDocumentInput = z.infer<typeof saveCfpDocumentSchema>;

function assertValidUuid(id: string): void {
  if (!UUID_REGEX.test(id)) {
    throw new ClinicalRecordNotFoundError(
      "Documento CFP não encontrado neste consultório.",
    );
  }
}

async function resolveCfpSnapshots(
  organizationId: string,
  userId: string,
  patientId: string,
  store: MentalistyStore,
): Promise<{
  organizationName: string;
  authorName: string;
  authorCrp: string;
  patientName: string;
  patientSocialName: string | null;
}> {
  assertValidUuid(patientId);
  const [orgDoc, settingsDoc, userDoc, profileDoc, patientDoc] =
    await Promise.all([
      store.getDoc<OrganizationDoc>(`organizations/${organizationId}`),
      store.getDoc<OrganizationSettingsDoc>(
        `organizations/${organizationId}/settings/default`,
      ),
      store.getDoc<UserDoc>(`users/${userId}`),
      store.getDoc<PsychologistProfileDoc>(`psychologist_profiles/${userId}`),
      store.getDoc<PatientDoc>(
        `organizations/${organizationId}/patients/${patientId}`,
      ),
    ]);

  if (!patientDoc || patientDoc.organizationId !== organizationId) {
    throw new ClinicalRecordNotFoundError(
      "Paciente não encontrado neste consultório.",
    );
  }

  return {
    organizationName: orgDoc?.name ?? "Consultório de Psicologia",
    authorName: resolvePsychologistDisplayName({
      userName: userDoc?.name,
      userEmail: userDoc?.email,
      pixRecipientName: settingsDoc?.pixRecipientName,
      organizationName: orgDoc?.name,
    }),
    authorCrp: profileDoc?.crpNumber?.trim() || "",
    patientName: patientDoc.fullName,
    patientSocialName: patientDoc.socialName ?? null,
  };
}

/**
 * Deterministic canonical payload hashed with SHA-256 on finalization.
 * Any post-finalization alteration immediately fails `verifyCfpDocumentIntegrity`.
 */
export function buildCfpDocumentCanonicalString(
  doc: Pick<
    CfpDocumentDoc,
    | "id"
    | "organizationId"
    | "patientId"
    | "authorUserId"
    | "authorNameSnapshot"
    | "authorCrpSnapshot"
    | "organizationNameSnapshot"
    | "patientNameSnapshot"
    | "patientSocialNameSnapshot"
    | "type"
    | "documentCode"
    | "issueDate"
    | "title"
    | "requester"
    | "purpose"
    | "certificateStatement"
    | "cidCode"
    | "leaveDays"
    | "validityNote"
    | "reportDemandDescription"
    | "reportProcedure"
    | "reportAnalysis"
    | "reportConclusion"
    | "reportReferences"
  >,
): string {
  const base: Record<string, unknown> = {
    v: "cfp-06-2019-v1",
    id: doc.id,
    organizationId: doc.organizationId,
    patientId: doc.patientId,
    authorUserId: doc.authorUserId,
    authorNameSnapshot: doc.authorNameSnapshot,
    authorCrpSnapshot: doc.authorCrpSnapshot,
    organizationNameSnapshot: doc.organizationNameSnapshot,
    patientNameSnapshot: doc.patientNameSnapshot,
    patientSocialNameSnapshot: doc.patientSocialNameSnapshot,
    type: doc.type,
    documentCode: doc.documentCode,
    issueDate: doc.issueDate,
    title: doc.title,
    requester: doc.requester,
    purpose: doc.purpose,
    certificateStatement: doc.certificateStatement,
    cidCode: doc.cidCode,
    leaveDays: doc.leaveDays,
    validityNote: doc.validityNote,
    reportDemandDescription: doc.reportDemandDescription,
    reportProcedure: doc.reportProcedure,
    reportAnalysis: doc.reportAnalysis,
    reportConclusion: doc.reportConclusion,
  };
  // Preserve 100% SHA-256 backwards compatibility for Art. 10 & Art. 11 docs finalized prior to v1.3
  if (
    doc.type === "PSYCHOLOGICAL_ASSESSMENT_REPORT" ||
    doc.type === "PSYCHOLOGICAL_OPINION" ||
    doc.reportReferences
  ) {
    base.reportReferences = doc.reportReferences ?? null;
  }
  return JSON.stringify(base);
}

export async function verifyCfpDocumentIntegrity(
  doc: CfpDocumentDoc,
): Promise<boolean> {
  if (doc.status !== "FINALIZED" || !doc.contentSha256) return false;
  const computed = await sha256Hex(buildCfpDocumentCanonicalString(doc));
  return computed === doc.contentSha256;
}

export async function listPatientCfpDocuments(
  organizationId: string,
  patientId: string,
  store: MentalistyStore = getStore(),
): Promise<CfpDocumentDoc[]> {
  assertValidUuid(patientId);
  const rows = await store.listCollection<CfpDocumentDoc>(
    `organizations/${organizationId}/cfp_documents`,
    [{ field: "patientId", value: patientId }],
  );

  return rows.sort((a, b) => {
    if (a.issueDate !== b.issueDate) {
      return b.issueDate.localeCompare(a.issueDate);
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export async function createCfpDocumentDraft(
  ctx: ClinicalActorContext,
  rawInput: SaveCfpDocumentInput,
  store: MentalistyStore = getStore(),
): Promise<CfpDocumentDoc> {
  const input = saveCfpDocumentSchema.parse(rawInput);
  const snap = await resolveCfpSnapshots(
    ctx.organizationId,
    ctx.userId,
    input.patientId,
    store,
  );

  const id = createUuid();
  const nowIso = new Date().toISOString();
  const prefix = CFP_DOCUMENT_TYPE_META[input.type].codePrefix;
  const documentCode = `${prefix}-${id.slice(0, 8).toUpperCase()}`;

  const doc: CfpDocumentDoc = {
    id,
    organizationId: ctx.organizationId,
    patientId: input.patientId,
    authorUserId: ctx.userId,
    authorNameSnapshot: snap.authorName,
    authorCrpSnapshot: snap.authorCrp || "CRP não informado",
    organizationNameSnapshot: snap.organizationName,
    patientNameSnapshot: snap.patientName,
    patientSocialNameSnapshot: snap.patientSocialName,
    type: input.type,
    status: "DRAFT",
    documentCode,
    issueDate: input.issueDate,
    title: input.title,
    requester: input.requester,
    purpose: input.purpose,
    certificateStatement: input.certificateStatement?.trim() || null,
    cidCode: input.cidCode?.trim() || null,
    leaveDays: input.leaveDays ?? null,
    validityNote: input.validityNote?.trim() || null,
    reportDemandDescription: input.reportDemandDescription?.trim() || null,
    reportProcedure: input.reportProcedure?.trim() || null,
    reportAnalysis: input.reportAnalysis?.trim() || null,
    reportConclusion: input.reportConclusion?.trim() || null,
    reportReferences: input.reportReferences?.trim() || null,
    finalizedAt: null,
    contentSha256: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await store.setDoc<CfpDocumentDoc>(
    `organizations/${ctx.organizationId}/cfp_documents/${id}`,
    doc,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "CFP_DOCUMENT_CREATED",
      resourceType: "cfp_document",
      resourceId: id,
      metadata: {
        patientId: input.patientId,
        type: input.type,
        documentCode,
      },
    },
    store,
  );

  return doc;
}

export async function updateCfpDocumentDraft(
  ctx: ClinicalActorContext,
  docId: string,
  rawInput: SaveCfpDocumentInput,
  store: MentalistyStore = getStore(),
): Promise<CfpDocumentDoc> {
  assertValidUuid(docId);
  const existing = await store.getDoc<CfpDocumentDoc>(
    `organizations/${ctx.organizationId}/cfp_documents/${docId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new ClinicalRecordNotFoundError(
      "Documento CFP não encontrado neste consultório.",
    );
  }
  if (existing.status === "FINALIZED") {
    throw new CfpDocumentLockedError();
  }

  const input = saveCfpDocumentSchema.parse(rawInput);
  const nowIso = new Date().toISOString();

  const patch: Partial<CfpDocumentDoc> = {
    issueDate: input.issueDate,
    title: input.title,
    requester: input.requester,
    purpose: input.purpose,
    certificateStatement: input.certificateStatement?.trim() || null,
    cidCode: input.cidCode?.trim() || null,
    leaveDays: input.leaveDays ?? null,
    validityNote: input.validityNote?.trim() || null,
    reportDemandDescription: input.reportDemandDescription?.trim() || null,
    reportProcedure: input.reportProcedure?.trim() || null,
    reportAnalysis: input.reportAnalysis?.trim() || null,
    reportConclusion: input.reportConclusion?.trim() || null,
    reportReferences: input.reportReferences?.trim() || null,
    updatedAt: nowIso,
  };

  await store.updateDoc<CfpDocumentDoc>(
    `organizations/${ctx.organizationId}/cfp_documents/${docId}`,
    patch,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "CFP_DOCUMENT_UPDATED",
      resourceType: "cfp_document",
      resourceId: docId,
      metadata: {
        patientId: existing.patientId,
        type: existing.type,
        documentCode: existing.documentCode,
      },
    },
    store,
  );

  return {
    ...existing,
    ...patch,
  };
}

function validateBeforeFinalize(doc: CfpDocumentDoc, crp: string): void {
  if (!crp || crp === "CRP não informado") {
    throw new InvalidClinicalOperationError(
      "Cadastre seu número de CRP em Configurações antes de finalizar um documento oficial CFP.",
    );
  }
  if (!doc.requester.trim() || doc.requester.trim().length < 2) {
    throw new InvalidClinicalOperationError(
      "Informe o Solicitante (item obrigatório na Identificação — Res. CFP nº 06/2019).",
    );
  }
  if (!doc.purpose.trim() || doc.purpose.trim().length < 5) {
    throw new InvalidClinicalOperationError(
      "Informe a Finalidade do documento (item obrigatório na Identificação — Res. CFP nº 06/2019).",
    );
  }

  if (doc.type === "PSYCHOLOGICAL_CERTIFICATE") {
    if (
      !doc.certificateStatement ||
      doc.certificateStatement.trim().length < 20
    ) {
      throw new InvalidClinicalOperationError(
        "O Atestado Psicológico (Art. 10) exige a descrição técnica do estado ou condição psicológica avaliada (mínimo 20 caracteres).",
      );
    }
    return;
  }

  // Parecer Psicológico — Art. 14 (5 itens obrigatórios: Identificação + Demanda/Questão Focal, Análise, Conclusão, Referências)
  if (doc.type === "PSYCHOLOGICAL_OPINION") {
    const missing: string[] = [];
    if (
      !doc.reportDemandDescription ||
      doc.reportDemandDescription.trim().length < 15
    ) {
      missing.push("2. Descrição da Demanda / Questão Focal");
    }
    if (!doc.reportAnalysis || doc.reportAnalysis.trim().length < 20) {
      missing.push("3. Análise");
    }
    if (!doc.reportConclusion || doc.reportConclusion.trim().length < 15) {
      missing.push("4. Conclusão");
    }
    if (!doc.reportReferences || doc.reportReferences.trim().length < 10) {
      missing.push("5. Referências");
    }
    if (missing.length > 0) {
      throw new InvalidClinicalOperationError(
        `Preencha todos os itens obrigatórios do Parecer Psicológico (Res. CFP nº 06/2019, Art. 14) antes de finalizar: ${missing.join(", ")}.`,
      );
    }
    return;
  }

  // Relatório (Art. 11 — 5 itens) e Laudo Psicológico (Art. 13 — 6 itens com Referências)
  const isLaudo = doc.type === "PSYCHOLOGICAL_ASSESSMENT_REPORT";
  const missingSections: string[] = [];
  if (
    !doc.reportDemandDescription ||
    doc.reportDemandDescription.trim().length < 15
  ) {
    missingSections.push("2. Descrição da Demanda");
  }
  if (!doc.reportProcedure || doc.reportProcedure.trim().length < 15) {
    missingSections.push("3. Procedimento");
  }
  if (!doc.reportAnalysis || doc.reportAnalysis.trim().length < 20) {
    missingSections.push("4. Análise");
  }
  if (!doc.reportConclusion || doc.reportConclusion.trim().length < 15) {
    missingSections.push("5. Conclusão");
  }
  if (
    isLaudo &&
    (!doc.reportReferences || doc.reportReferences.trim().length < 10)
  ) {
    missingSections.push("6. Referências");
  }

  if (missingSections.length > 0) {
    throw new InvalidClinicalOperationError(
      `Preencha todos os itens obrigatórios do ${isLaudo ? "Laudo Psicológico (Res. CFP nº 06/2019, Art. 13)" : "Relatório Psicológico (Res. CFP nº 06/2019, Art. 11)"} antes de finalizar: ${missingSections.join(", ")}.`,
    );
  }
}

export async function finalizeCfpDocument(
  ctx: ClinicalActorContext,
  docId: string,
  store: MentalistyStore = getStore(),
): Promise<CfpDocumentDoc> {
  assertValidUuid(docId);
  const existing = await store.getDoc<CfpDocumentDoc>(
    `organizations/${ctx.organizationId}/cfp_documents/${docId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new ClinicalRecordNotFoundError(
      "Documento CFP não encontrado neste consultório.",
    );
  }
  if (existing.status === "FINALIZED") {
    throw new CfpDocumentLockedError();
  }

  const snap = await resolveCfpSnapshots(
    ctx.organizationId,
    ctx.userId,
    existing.patientId,
    store,
  );
  validateBeforeFinalize(existing, snap.authorCrp);

  const nowIso = new Date().toISOString();
  const candidate: CfpDocumentDoc = {
    ...existing,
    authorNameSnapshot: snap.authorName,
    authorCrpSnapshot: snap.authorCrp,
    organizationNameSnapshot: snap.organizationName,
    patientNameSnapshot: snap.patientName,
    patientSocialNameSnapshot: snap.patientSocialName,
    status: "FINALIZED",
    finalizedAt: nowIso,
    updatedAt: nowIso,
  };

  const contentSha256 = await sha256Hex(
    buildCfpDocumentCanonicalString(candidate),
  );
  const finalizedDoc: CfpDocumentDoc = {
    ...candidate,
    contentSha256,
  };

  await store.updateDoc<CfpDocumentDoc>(
    `organizations/${ctx.organizationId}/cfp_documents/${docId}`,
    {
      authorNameSnapshot: finalizedDoc.authorNameSnapshot,
      authorCrpSnapshot: finalizedDoc.authorCrpSnapshot,
      organizationNameSnapshot: finalizedDoc.organizationNameSnapshot,
      patientNameSnapshot: finalizedDoc.patientNameSnapshot,
      patientSocialNameSnapshot: finalizedDoc.patientSocialNameSnapshot,
      status: "FINALIZED",
      finalizedAt: nowIso,
      contentSha256,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "CFP_DOCUMENT_FINALIZED",
      resourceType: "cfp_document",
      resourceId: docId,
      metadata: {
        patientId: existing.patientId,
        type: existing.type,
        documentCode: existing.documentCode,
        sha256Prefix: contentSha256.slice(0, 12),
      },
    },
    store,
  );

  return finalizedDoc;
}

export async function auditCfpDocumentExport(
  ctx: ClinicalActorContext,
  doc: CfpDocumentDoc,
  store: MentalistyStore = getStore(),
): Promise<void> {
  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "CFP_DOCUMENT_EXPORTED",
      resourceType: "cfp_document",
      resourceId: doc.id,
      metadata: {
        patientId: doc.patientId,
        type: doc.type,
        documentCode: doc.documentCode,
        status: doc.status,
      },
    },
    store,
  );
}

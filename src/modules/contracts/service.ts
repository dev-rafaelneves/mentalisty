import { z } from "zod";
import { auditLog } from "@/lib/audit";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  OrganizationDoc,
  OrganizationSettingsDoc,
  PatientDoc,
  PsychologistProfileDoc,
  PublicContractDoc,
  TherapeuticContractDoc,
  UserDoc,
} from "@/lib/firebase/types";
import { createUuid, generateRandomToken, sha256Hex } from "@/lib/id";
import {
  formatCentsToBrl,
  formatCpf,
  isValidCpf,
  normalizeDigits,
  parseBrlToCents,
  resolvePsychologistDisplayName,
} from "@/lib/validators";
import { LGPD_CURRENT_CONSENT_VERSION } from "@/modules/patients/validators";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CONTRACT_VERSION = "1.0";

export const CONTRACT_PLACEHOLDERS: Array<{
  token: string;
  label: string;
  example: string;
}> = [
  { token: "{paciente}", label: "Nome do paciente", example: "Maria Silva" },
  { token: "{cpf_paciente}", label: "CPF do paciente", example: "123.456.789-00" },
  { token: "{psicologo}", label: "Psicólogo(a)", example: "Dra. Sofia Mendes" },
  { token: "{crp}", label: "CRP", example: "06/123456" },
  { token: "{consultorio}", label: "Nome do consultório", example: "Consultório Sofia Mendes" },
  { token: "{valor_sessao}", label: "Valor da sessão", example: "R$ 180,00" },
  { token: "{duracao}", label: "Duração (min)", example: "50 minutos" },
  { token: "{modalidade}", label: "Modalidade", example: "Online (Telepsicologia)" },
  {
    token: "{politica_cancelamento}",
    label: "Política de faltas",
    example: "Aviso com 24h de antecedência",
  },
  { token: "{data}", label: "Data de emissão", example: "24/12/2026" },
];

export const DEFAULT_THERAPEUTIC_CONTRACT_TEMPLATE = `CONTRATO DE PRESTAÇÃO DE SERVIÇOS PSICOLÓGICOS

CONTRATANTE (Paciente): {paciente} ({cpf_paciente})
CONTRATADO(A) (Profissional): {psicologo} · CRP {crp} — {consultorio}
DATA DE EMISSÃO: {data}

CLÁUSULA 1ª — DO OBJETO E DA MODALIDADE
O presente contrato tem por objeto a prestação de serviços de psicoterapia clínica na modalidade {modalidade}, com sessões individuais de duração média de {duracao}, conduzidas em conformidade com o Código de Ética Profissional do Psicólogo e as Resoluções vigentes do Conselho Federal de Psicologia (CFP).

CLÁUSULA 2ª — DOS HONORÁRIOS E PAGAMENTO
Pelos serviços psicológicos prestados, o(a) CONTRATANTE pagará o valor acordado de {valor_sessao} por sessão (ou conforme pacote mensal previamente ajustado), via Pix ou meio combinado. Os recibos de pagamento para fins fiscais (Receita Saúde / IRPF) serão emitidos mediante confirmação do recebimento.

CLÁUSULA 3ª — FALTAS, ATRASOS E REMARCAÇÕES
{politica_cancelamento} Em caso de atraso do(a) paciente, a sessão será encerrada no horário originalmente previsto, visando respeitar o agendamento dos demais pacientes.

CLÁUSULA 4ª — SIGILO PROFISSIONAL E LGPD (LEI Nº 13.709/2018)
Todas as informações compartilhadas no processo psicoterapêutico são estritamente protegidas pelo sigilo profissional (Art. 9º do Código de Ética do Psicólogo), ressalvadas apenas as exceções legais e éticas de risco iminente à vida ou integridade. O prontuário psicológico é mantido sob guarda mínima legal de 5 (cinco) anos (Res. CFP nº 01/2009), utilizando a plataforma Mentalisty como operadora de tecnologia em conformidade com a LGPD.

CLÁUSULA 5ª — TELEPSICOLOGIA (RES. CFP Nº 09/2024)
Nos atendimentos realizados por meio de tecnologia da informação e comunicação (online), ambas as partes comprometem-se a utilizar ambiente reservado que assegure a privacidade da sessão, sendo expressamente vedada a gravação de áudio ou vídeo sem autorização prévia e escrita de ambas as partes.

CLÁUSULA 6ª — VIGÊNCIA E ENCERRAMENTO
Este contrato tem prazo indeterminado, podendo ser encerrado a qualquer momento por qualquer das partes, recomendando-se a realização de ao menos uma sessão de encerramento para fechamento ético e clínico do processo terapêutico.`;

export interface ContractActorContext {
  userId: string;
  organizationId: string;
}

export class ContractNotFoundError extends Error {
  constructor(message = "Contrato terapêutico não encontrado.") {
    super(message);
    this.name = "ContractNotFoundError";
  }
}

export class ContractTokenError extends Error {
  readonly code: "INVALID" | "EXPIRED" | "SIGNED";
  constructor(code: "INVALID" | "EXPIRED" | "SIGNED", message: string) {
    super(message);
    this.name = "ContractTokenError";
    this.code = code;
  }
}

export class ContractLockedError extends Error {
  constructor(
    message = "Este contrato já foi assinado pelo paciente e está permanentemente travado (imutável).",
  ) {
    super(message);
    this.name = "ContractLockedError";
  }
}

export const saveContractTemplateSchema = z.object({
  template: z
    .string()
    .trim()
    .min(80, "O modelo de contrato precisa ter pelo menos 80 caracteres.")
    .max(20000, "Máximo de 20.000 caracteres."),
});

export const submitPublicContractSignatureSchema = z.object({
  signerFullName: z
    .string()
    .trim()
    .min(3, "Informe seu nome completo para assinatura.")
    .max(160, "Máximo de 160 caracteres."),
  signerCpf: z
    .string()
    .trim()
    .refine(
      (val) => isValidCpf(val),
      "Informe um CPF válido (11 dígitos) para autenticar o aceite.",
    ),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({
      message:
        "É necessário marcar a concordância expressa com o Contrato Terapêutico e a LGPD.",
    }),
  }),
});

export type SubmitPublicContractSignatureInput = z.infer<
  typeof submitPublicContractSignatureSchema
>;

export function resolveOrganizationContractTemplate(
  settingsDoc?: Pick<OrganizationSettingsDoc, "therapeuticContractTemplate"> | null,
): string {
  const saved = settingsDoc?.therapeuticContractTemplate?.trim();
  return saved && saved.length >= 40
    ? saved
    : DEFAULT_THERAPEUTIC_CONTRACT_TEMPLATE;
}

export function renderContractTemplate(
  template: string,
  variables: Record<string, string>,
): string {
  let rendered = template;
  for (const [key, value] of Object.entries(variables)) {
    const token = key.startsWith("{") ? key : `{${key}}`;
    rendered = rendered.split(token).join(value);
  }
  return rendered;
}

export function buildSignedContractCanonicalString(payload: {
  contractId: string;
  organizationId: string;
  patientId: string;
  contractCode: string;
  version: string;
  renderedBody: string;
  signerFullName: string;
  signerCpfDigits: string;
  signedAt: string;
  acceptedTerms: boolean;
  acceptedLgpdVersion: string;
}): string {
  return JSON.stringify({
    v: "mentalisty-contract-v1",
    contractId: payload.contractId,
    organizationId: payload.organizationId,
    patientId: payload.patientId,
    contractCode: payload.contractCode,
    version: payload.version,
    renderedBody: payload.renderedBody,
    signerFullName: payload.signerFullName.trim(),
    signerCpfDigits: payload.signerCpfDigits,
    signedAt: payload.signedAt,
    acceptedTerms: payload.acceptedTerms,
    acceptedLgpdVersion: payload.acceptedLgpdVersion,
  });
}

export async function verifyContractIntegrity(
  doc: TherapeuticContractDoc,
): Promise<boolean> {
  if (
    doc.status !== "SIGNED" ||
    !doc.contentSha256 ||
    !doc.signedAt ||
    !doc.signerFullName ||
    !doc.signerCpfDigits
  ) {
    return false;
  }

  const computed = await sha256Hex(
    buildSignedContractCanonicalString({
      contractId: doc.id,
      organizationId: doc.organizationId,
      patientId: doc.patientId,
      contractCode: doc.contractCode,
      version: doc.version,
      renderedBody: doc.renderedBody,
      signerFullName: doc.signerFullName,
      signerCpfDigits: doc.signerCpfDigits,
      signedAt: doc.signedAt,
      acceptedTerms: doc.acceptedTerms,
      acceptedLgpdVersion:
        doc.acceptedLgpdVersion ?? LGPD_CURRENT_CONSENT_VERSION,
    }),
  );
  return computed === doc.contentSha256;
}

export async function saveTherapeuticContractTemplate(
  ctx: ContractActorContext,
  rawTemplate: string,
  store: MentalistyStore = getStore(),
): Promise<string> {
  const { template } = saveContractTemplateSchema.parse({
    template: rawTemplate,
  });
  const nowIso = new Date().toISOString();

  await store.updateDoc<OrganizationSettingsDoc>(
    `organizations/${ctx.organizationId}/settings/default`,
    {
      therapeuticContractTemplate: template,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "CONTRACT_TEMPLATE_UPDATED",
      resourceType: "organization_settings",
      resourceId: ctx.organizationId,
      metadata: {
        charLength: template.length,
      },
    },
    store,
  );

  return template;
}

export async function createTherapeuticContractForPatient(
  ctx: ContractActorContext,
  patientId: string,
  options?: {
    customTitle?: string;
    customBody?: string;
    sessionPriceBrl?: string;
    expiresInDays?: number;
  },
  store: MentalistyStore = getStore(),
): Promise<{
  contract: TherapeuticContractDoc;
  rawToken: string;
  expiresAt: Date;
}> {
  if (!UUID_REGEX.test(patientId)) {
    throw new ContractNotFoundError("Paciente não encontrado neste consultório.");
  }

  const [patientDoc, orgDoc, settingsDoc, userDoc, profileDoc] =
    await Promise.all([
      store.getDoc<PatientDoc>(
        `organizations/${ctx.organizationId}/patients/${patientId}`,
      ),
      store.getDoc<OrganizationDoc>(`organizations/${ctx.organizationId}`),
      store.getDoc<OrganizationSettingsDoc>(
        `organizations/${ctx.organizationId}/settings/default`,
      ),
      store.getDoc<UserDoc>(`users/${ctx.userId}`),
      store.getDoc<PsychologistProfileDoc>(`psychologist_profiles/${ctx.userId}`),
    ]);

  if (!patientDoc || patientDoc.organizationId !== ctx.organizationId) {
    throw new ContractNotFoundError("Paciente não encontrado neste consultório.");
  }

  const organizationName = orgDoc?.name ?? "Consultório de Psicologia";
  const psychologistName = resolvePsychologistDisplayName({
    userName: userDoc?.name,
    userEmail: userDoc?.email,
    pixRecipientName: settingsDoc?.pixRecipientName,
    organizationName,
  });
  const psychologistCrp = profileDoc?.crpNumber?.trim() || "CRP não informado";

  const priceCents = options?.sessionPriceBrl?.trim()
    ? parseBrlToCents(options.sessionPriceBrl)
    : (patientDoc.defaultSessionPriceCents ??
        settingsDoc?.defaultSessionPriceCents ??
        18000);
  const durationMin = settingsDoc?.defaultSessionDurationMin ?? 50;
  const cancellationPolicy =
    settingsDoc?.cancellationPolicyNote?.trim() ||
    "Cancelamentos ou remarcações devem ser comunicados com antecedência mínima de 24 (vinte e quatro) horas; ausências sem aviso prévio poderão ser cobradas integralmente.";
  const modalityLabel =
    patientDoc.defaultModality === "ONLINE"
      ? "Online (Telepsicologia)"
      : "Presencial";

  const now = new Date();
  const nowIso = now.toISOString();
  const todayBr = now.toLocaleDateString("pt-BR");

  const baseTemplate =
    options?.customBody?.trim() ||
    resolveOrganizationContractTemplate(settingsDoc);

  const renderedBody = renderContractTemplate(baseTemplate, {
    paciente: patientDoc.socialName
      ? `${patientDoc.socialName} (${patientDoc.fullName})`
      : patientDoc.fullName,
    cpf_paciente: patientDoc.cpfDigits
      ? `CPF ${formatCpf(patientDoc.cpfDigits)}`
      : "CPF a confirmar na assinatura",
    psicologo: psychologistName,
    crp: psychologistCrp,
    consultorio: organizationName,
    valor_sessao: formatCentsToBrl(priceCents),
    duracao: `${durationMin} minutos`,
    modalidade: modalityLabel,
    politica_cancelamento: cancellationPolicy,
    data: todayBr,
  });

  const id = createUuid();
  const contractCode = `CTR-${id.slice(0, 8).toUpperCase()}`;
  const rawToken = generateRandomToken(32);
  const expiresInDays = options?.expiresInDays ?? 14;
  const expiresAt = new Date(
    now.getTime() + expiresInDays * 24 * 60 * 60 * 1000,
  );
  const title =
    options?.customTitle?.trim() ||
    "Contrato de Prestação de Serviços Psicológicos";

  const contractDoc: TherapeuticContractDoc = {
    id,
    organizationId: ctx.organizationId,
    patientId,
    authorUserId: ctx.userId,
    contractCode,
    title,
    version: CONTRACT_VERSION,
    organizationNameSnapshot: organizationName,
    psychologistNameSnapshot: psychologistName,
    psychologistCrpSnapshot: psychologistCrp,
    patientNameSnapshot: patientDoc.fullName,
    patientSocialNameSnapshot: patientDoc.socialName ?? null,
    renderedBody,
    status: "PENDING_SIGNATURE",
    publicToken: rawToken,
    expiresAt: expiresAt.toISOString(),
    signedAt: null,
    signerFullName: null,
    signerCpfDigits: null,
    acceptedTerms: false,
    acceptedLgpdVersion: null,
    contentSha256: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const publicDoc: PublicContractDoc = {
    token: rawToken,
    contractId: id,
    organizationId: ctx.organizationId,
    organizationName,
    psychologistName,
    psychologistCrp,
    patientId,
    patientNamePrefill: patientDoc.fullName,
    contractCode,
    title,
    version: CONTRACT_VERSION,
    renderedBody,
    expiresAt: expiresAt.toISOString(),
    expiresAtMs: expiresAt.getTime(),
    signedAt: null,
    signerFullName: null,
    signerCpfDigits: null,
    acceptedTerms: false,
    acceptedLgpdVersion: null,
    contentSha256: null,
    createdAt: nowIso,
  };

  await Promise.all([
    store.setDoc<TherapeuticContractDoc>(
      `organizations/${ctx.organizationId}/therapeutic_contracts/${id}`,
      contractDoc,
    ),
    store.setDoc<PublicContractDoc>(`public_contracts/${rawToken}`, publicDoc),
  ]);

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "CONTRACT_CREATED",
      resourceType: "therapeutic_contract",
      resourceId: id,
      metadata: {
        patientId,
        contractCode,
        expiresInDays,
      },
    },
    store,
  );

  return { contract: contractDoc, rawToken, expiresAt };
}

export type PublicContractValidationResult =
  | { state: "invalid" }
  | { state: "expired" }
  | { state: "signed"; organizationName: string; contractCode: string }
  | {
      state: "valid";
      contractId: string;
      contractCode: string;
      title: string;
      version: string;
      organizationName: string;
      psychologistName: string;
      psychologistCrp: string;
      patientNamePrefill: string;
      renderedBody: string;
      expiresAt: Date;
    };

export async function validatePublicContractToken(
  rawToken: string,
  store: MentalistyStore = getStore(),
): Promise<PublicContractValidationResult> {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
    return { state: "invalid" };
  }

  let doc: PublicContractDoc | null = null;
  try {
    doc = await store.getDoc<PublicContractDoc>(`public_contracts/${rawToken}`);
  } catch {
    return { state: "expired" };
  }

  if (!doc) return { state: "invalid" };
  if (doc.signedAt) {
    return {
      state: "signed",
      organizationName: doc.organizationName,
      contractCode: doc.contractCode,
    };
  }
  if (doc.expiresAtMs <= Date.now()) {
    return { state: "expired" };
  }

  return {
    state: "valid",
    contractId: doc.contractId,
    contractCode: doc.contractCode,
    title: doc.title,
    version: doc.version,
    organizationName: doc.organizationName,
    psychologistName: doc.psychologistName,
    psychologistCrp: doc.psychologistCrp,
    patientNamePrefill: doc.patientNamePrefill,
    renderedBody: doc.renderedBody,
    expiresAt: new Date(doc.expiresAt),
  };
}

export async function submitPublicContractSignature(
  rawToken: string,
  rawInput: SubmitPublicContractSignatureInput,
  store: MentalistyStore = getStore(),
): Promise<{
  signedContractSnapshot: TherapeuticContractDoc;
}> {
  const input = submitPublicContractSignatureSchema.parse(rawInput);

  let doc: PublicContractDoc | null = null;
  try {
    doc = await store.getDoc<PublicContractDoc>(`public_contracts/${rawToken}`);
  } catch {
    throw new ContractTokenError(
      "EXPIRED",
      "Este link de contrato expirou ou já foi assinado. Solicite um novo link ao seu psicólogo.",
    );
  }

  if (!doc) {
    throw new ContractTokenError("INVALID", "Link de contrato inválido.");
  }
  if (doc.signedAt) {
    throw new ContractTokenError(
      "SIGNED",
      "Este contrato já foi assinado anteriormente.",
    );
  }
  if (doc.expiresAtMs <= Date.now()) {
    throw new ContractTokenError(
      "EXPIRED",
      "Este link de contrato expirou. Solicite um novo link ao seu psicólogo.",
    );
  }

  const signerCpfDigits = normalizeDigits(input.signerCpf);
  const signedAt = new Date().toISOString();
  const acceptedLgpdVersion = LGPD_CURRENT_CONSENT_VERSION;

  const contentSha256 = await sha256Hex(
    buildSignedContractCanonicalString({
      contractId: doc.contractId,
      organizationId: doc.organizationId,
      patientId: doc.patientId,
      contractCode: doc.contractCode,
      version: doc.version,
      renderedBody: doc.renderedBody,
      signerFullName: input.signerFullName,
      signerCpfDigits,
      signedAt,
      acceptedTerms: true,
      acceptedLgpdVersion,
    }),
  );

  // Single-use update enforced directly by Firestore Security Rules (renderedBody is immutable)
  await store.updateDoc<PublicContractDoc>(`public_contracts/${rawToken}`, {
    signedAt,
    signerFullName: input.signerFullName.trim(),
    signerCpfDigits,
    acceptedTerms: true,
    acceptedLgpdVersion,
    contentSha256,
  });

  const signedContractSnapshot: TherapeuticContractDoc = {
    id: doc.contractId,
    organizationId: doc.organizationId,
    patientId: doc.patientId,
    authorUserId: "",
    contractCode: doc.contractCode,
    title: doc.title,
    version: doc.version,
    organizationNameSnapshot: doc.organizationName,
    psychologistNameSnapshot: doc.psychologistName,
    psychologistCrpSnapshot: doc.psychologistCrp,
    patientNameSnapshot: doc.patientNamePrefill,
    patientSocialNameSnapshot: null,
    renderedBody: doc.renderedBody,
    status: "SIGNED",
    publicToken: null,
    expiresAt: doc.expiresAt,
    signedAt,
    signerFullName: input.signerFullName.trim(),
    signerCpfDigits,
    acceptedTerms: true,
    acceptedLgpdVersion,
    contentSha256,
    createdAt: doc.createdAt,
    updatedAt: signedAt,
  };

  return { signedContractSnapshot };
}

/**
 * Lists patient contracts and automatically imports any signed `public_contracts/{token}`
 * into the tenant's private `therapeutic_contracts/{id}` (100% Firebase Spark).
 */
export async function listPatientContracts(
  ctx: ContractActorContext,
  patientId: string,
  store: MentalistyStore = getStore(),
): Promise<TherapeuticContractDoc[]> {
  if (!UUID_REGEX.test(patientId)) {
    throw new ContractNotFoundError("Paciente não encontrado neste consultório.");
  }

  const rows = await store.listCollection<TherapeuticContractDoc>(
    `organizations/${ctx.organizationId}/therapeutic_contracts`,
    [{ field: "patientId", value: patientId }],
  );

  const reconciled: TherapeuticContractDoc[] = [];

  for (const row of rows) {
    if (row.status === "PENDING_SIGNATURE" && row.publicToken) {
      const pubDoc = await store
        .getDoc<PublicContractDoc>(`public_contracts/${row.publicToken}`)
        .catch(() => null);

      if (
        pubDoc &&
        pubDoc.signedAt &&
        pubDoc.acceptedTerms &&
        pubDoc.signerFullName &&
        pubDoc.contentSha256
      ) {
        const nowIso = new Date().toISOString();
        const updated: TherapeuticContractDoc = {
          ...row,
          status: "SIGNED",
          publicToken: null,
          signedAt: pubDoc.signedAt,
          signerFullName: pubDoc.signerFullName,
          signerCpfDigits: pubDoc.signerCpfDigits,
          acceptedTerms: true,
          acceptedLgpdVersion:
            pubDoc.acceptedLgpdVersion ?? LGPD_CURRENT_CONSENT_VERSION,
          contentSha256: pubDoc.contentSha256,
          updatedAt: nowIso,
        };

        await store.updateDoc<TherapeuticContractDoc>(
          `organizations/${ctx.organizationId}/therapeutic_contracts/${row.id}`,
          {
            status: "SIGNED",
            publicToken: null,
            signedAt: updated.signedAt,
            signerFullName: updated.signerFullName,
            signerCpfDigits: updated.signerCpfDigits,
            acceptedTerms: true,
            acceptedLgpdVersion: updated.acceptedLgpdVersion,
            contentSha256: updated.contentSha256,
            updatedAt: nowIso,
          },
        );

        // Enrich patient CPF / LGPD consent if not yet recorded
        const patientDoc = await store.getDoc<PatientDoc>(
          `organizations/${ctx.organizationId}/patients/${patientId}`,
        );
        if (patientDoc) {
          const patientPatch: Partial<PatientDoc> = {};
          if (!patientDoc.cpfDigits && pubDoc.signerCpfDigits) {
            patientPatch.cpfDigits = pubDoc.signerCpfDigits;
          }
          if (!patientDoc.lgpdConsentAt) {
            patientPatch.lgpdConsentAt = pubDoc.signedAt;
            patientPatch.lgpdConsentVersion =
              pubDoc.acceptedLgpdVersion ?? LGPD_CURRENT_CONSENT_VERSION;
          }
          if (Object.keys(patientPatch).length > 0) {
            patientPatch.updatedAt = nowIso;
            await store.updateDoc<PatientDoc>(
              `organizations/${ctx.organizationId}/patients/${patientId}`,
              patientPatch,
            );
          }
        }

        // Clean up spent public token doc
        await store
          .deleteDoc(`public_contracts/${row.publicToken}`)
          .catch(() => {});

        await auditLog(
          {
            organizationId: ctx.organizationId,
            actorUserId: ctx.userId,
            action: "CONTRACT_SIGNED",
            resourceType: "therapeutic_contract",
            resourceId: row.id,
            metadata: {
              patientId,
              contractCode: row.contractCode,
              sha256Prefix: pubDoc.contentSha256.slice(0, 12),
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

  return reconciled.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function revokePendingContract(
  ctx: ContractActorContext,
  contractId: string,
  store: MentalistyStore = getStore(),
): Promise<void> {
  if (!UUID_REGEX.test(contractId)) {
    throw new ContractNotFoundError();
  }
  const existing = await store.getDoc<TherapeuticContractDoc>(
    `organizations/${ctx.organizationId}/therapeutic_contracts/${contractId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new ContractNotFoundError();
  }
  if (existing.status === "SIGNED") {
    throw new ContractLockedError();
  }

  const nowIso = new Date().toISOString();
  if (existing.publicToken) {
    await store
      .deleteDoc(`public_contracts/${existing.publicToken}`)
      .catch(() => {});
  }

  await store.updateDoc<TherapeuticContractDoc>(
    `organizations/${ctx.organizationId}/therapeutic_contracts/${contractId}`,
    {
      status: "REVOKED",
      publicToken: null,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "CONTRACT_REVOKED",
      resourceType: "therapeutic_contract",
      resourceId: contractId,
      metadata: {
        patientId: existing.patientId,
        contractCode: existing.contractCode,
      },
    },
    store,
  );
}

export async function auditContractExport(
  ctx: ContractActorContext,
  contract: TherapeuticContractDoc,
  store: MentalistyStore = getStore(),
): Promise<void> {
  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "CONTRACT_EXPORTED",
      resourceType: "therapeutic_contract",
      resourceId: contract.id,
      metadata: {
        patientId: contract.patientId,
        contractCode: contract.contractCode,
        status: contract.status,
      },
    },
    store,
  );
}

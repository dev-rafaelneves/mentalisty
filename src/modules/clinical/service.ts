import { auditLog } from "@/lib/audit";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  ClinicalEvolutionAddendumDoc,
  ClinicalEvolutionDoc,
  ClinicalRecordType,
  OrganizationDoc,
  OrganizationSettingsDoc,
  PatientAnamnesisDoc,
  PatientDoc,
  PrivateNoteDoc,
  PsychologistProfileDoc,
  SessionDoc,
  UserDoc,
} from "@/lib/firebase/types";
import { createUuid, sha256Hex } from "@/lib/id";
import { resolvePsychologistDisplayName } from "@/lib/validators";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
  formatTimeInTz,
} from "@/modules/scheduling/date-utils";
import {
  SESSION_STATUS_META,
  type SessionStatus,
} from "@/modules/scheduling/validators";
import {
  CLINICAL_RECORD_TYPE_META,
  createAddendumSchema,
  createEvolutionSchema,
  createPrivateNoteSchema,
  normalizeTags,
  updateEvolutionSchema,
  updatePrivateNoteSchema,
  type CreateAddendumInput,
  type CreateEvolutionInput,
  type CreatePrivateNoteInput,
  type UpdateEvolutionInput,
  type UpdatePrivateNoteInput,
} from "./validators";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ClinicalActorContext {
  userId: string;
  organizationId: string;
}

export class ClinicalRecordNotFoundError extends Error {
  constructor(message = "Registro clínico não encontrado neste consultório.") {
    super(message);
    this.name = "ClinicalRecordNotFoundError";
  }
}

export class EvolutionLockedError extends Error {
  constructor(
    message = "Esta evolução já foi finalizada e está travada (imutável conforme Res. CFP nº 01/2009). Utilize 'Adicionar adendo' para retificações.",
  ) {
    super(message);
    this.name = "EvolutionLockedError";
  }
}

export class InvalidClinicalOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidClinicalOperationError";
  }
}

export class PrivateNoteAccessError extends Error {
  constructor(
    message = "Anotações privadas são de acesso exclusivo do psicólogo autor.",
  ) {
    super(message);
    this.name = "PrivateNoteAccessError";
  }
}

function assertValidUuid(id: string): void {
  if (!UUID_REGEX.test(id)) {
    throw new ClinicalRecordNotFoundError();
  }
}

async function assertPatientInOrganization(
  organizationId: string,
  patientId: string,
  store: MentalistyStore,
): Promise<PatientDoc> {
  assertValidUuid(patientId);
  const patient = await store.getDoc<PatientDoc>(
    `organizations/${organizationId}/patients/${patientId}`,
  );
  if (!patient || patient.organizationId !== organizationId) {
    throw new ClinicalRecordNotFoundError(
      "Paciente não encontrado neste consultório.",
    );
  }
  return patient;
}

async function assertOptionalSessionForPatient(
  organizationId: string,
  patientId: string,
  sessionId: string | null | undefined,
  store: MentalistyStore,
): Promise<string | null> {
  if (!sessionId) return null;
  assertValidUuid(sessionId);
  const session = await store.getDoc<SessionDoc>(
    `organizations/${organizationId}/sessions/${sessionId}`,
  );
  if (
    !session ||
    session.organizationId !== organizationId ||
    session.patientId !== patientId
  ) {
    throw new InvalidClinicalOperationError(
      "A sessão vinculada não pertence a este paciente.",
    );
  }
  return session.id;
}

async function resolveAuthorSnapshot(
  organizationId: string,
  userId: string,
  store: MentalistyStore,
): Promise<{ name: string; crp: string }> {
  const [userDoc, profileDoc, orgDoc, settingsDoc] = await Promise.all([
    store.getDoc<UserDoc>(`users/${userId}`),
    store.getDoc<PsychologistProfileDoc>(`psychologist_profiles/${userId}`),
    store.getDoc<OrganizationDoc>(`organizations/${organizationId}`),
    store.getDoc<OrganizationSettingsDoc>(
      `organizations/${organizationId}/settings/default`,
    ),
  ]);
  return {
    name: resolvePsychologistDisplayName({
      userName: userDoc?.name,
      userEmail: userDoc?.email,
      pixRecipientName: settingsDoc?.pixRecipientName,
      organizationName: orgDoc?.name,
    }),
    crp: profileDoc?.crpNumber?.trim() || "CRP não informado",
  };
}

export function buildEvolutionCanonicalString(payload: {
  organizationId: string;
  patientId: string;
  evolutionDate: string;
  recordType: ClinicalRecordType;
  title: string;
  procedures: string | null;
  content: string;
  authorUserId: string;
  authorCrpSnapshot: string;
  finalizedAt: string;
}): string {
  return [
    "MENTALISTY_CFP_EVOLUTION_V1",
    payload.organizationId,
    payload.patientId,
    payload.evolutionDate,
    payload.recordType,
    payload.title.trim(),
    (payload.procedures ?? "").trim(),
    payload.content.trim(),
    payload.authorUserId,
    payload.authorCrpSnapshot,
    payload.finalizedAt,
  ].join("\n|\n");
}

export function buildAddendumCanonicalString(payload: {
  organizationId: string;
  evolutionId: string;
  patientId: string;
  authorUserId: string;
  authorCrpSnapshot: string;
  content: string;
  createdAt: string;
}): string {
  return [
    "MENTALISTY_CFP_ADDENDUM_V1",
    payload.organizationId,
    payload.evolutionId,
    payload.patientId,
    payload.authorUserId,
    payload.authorCrpSnapshot,
    payload.content.trim(),
    payload.createdAt,
  ].join("\n|\n");
}

export async function verifyEvolutionIntegrity(
  evolution: ClinicalEvolutionItem,
): Promise<boolean> {
  if (
    evolution.status !== "FINALIZED" ||
    !evolution.finalizedAt ||
    !evolution.contentSha256 ||
    !evolution.authorCrpSnapshot
  ) {
    return false;
  }

  const expected = await sha256Hex(
    buildEvolutionCanonicalString({
      organizationId: evolution.organizationId,
      patientId: evolution.patientId,
      evolutionDate: evolution.evolutionDate,
      recordType: evolution.recordType,
      title: evolution.title,
      procedures: evolution.procedures,
      content: evolution.content,
      authorUserId: evolution.authorUserId,
      authorCrpSnapshot: evolution.authorCrpSnapshot,
      finalizedAt: evolution.finalizedAt,
    }),
  );

  return expected === evolution.contentSha256;
}

// =============================================================================
// Public View Types
// =============================================================================

export interface ClinicalSessionOption {
  id: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  status: SessionStatus;
  statusLabel: string;
  modality: "ONLINE" | "IN_PERSON";
}

export interface ClinicalEvolutionAddendumItem {
  id: string;
  evolutionId: string;
  authorUserId: string;
  authorNameSnapshot: string;
  authorCrpSnapshot: string;
  content: string;
  contentSha256: string;
  createdAt: string;
}

export interface ClinicalEvolutionItem {
  id: string;
  organizationId: string;
  patientId: string;
  sessionId: string | null;
  authorUserId: string;
  authorNameSnapshot: string;
  authorCrpSnapshot: string | null;
  evolutionDate: string;
  recordType: ClinicalRecordType;
  title: string;
  procedures: string | null;
  content: string;
  status: "DRAFT" | "FINALIZED";
  finalizedAt: string | null;
  contentSha256: string | null;
  createdAt: string;
  updatedAt: string;
  addendums: ClinicalEvolutionAddendumItem[];
}

export interface PrivateNoteItem {
  id: string;
  organizationId: string;
  patientId: string;
  sessionId: string | null;
  authorUserId: string;
  noteDate: string;
  title: string;
  content: string;
  tags: string[];
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProntuarioExportDocument {
  exportedAt: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string;
  patient: {
    id: string;
    fullName: string;
    socialName: string | null;
    birthDate: string | null;
    lgpdConsentAt: string | null;
    lgpdConsentVersion: string | null;
  };
  anamnesis: Array<{ question: string; answer: string }> | null;
  evolutions: ClinicalEvolutionItem[];
  excludedDraftCount: number;
  privateNotesExcludedNotice: string;
}

// =============================================================================
// Patient Sessions Helper (Link Evolution / Private Note to Agenda Session)
// =============================================================================

export async function listPatientSessionsForClinical(
  organizationId: string,
  patientId: string,
  store: MentalistyStore = getStore(),
): Promise<ClinicalSessionOption[]> {
  await assertPatientInOrganization(organizationId, patientId, store);

  const rows = await store.listCollection<SessionDoc>(
    `organizations/${organizationId}/sessions`,
    [{ field: "patientId", value: patientId }],
  );

  return rows
    .sort((a, b) => b.startsAtMs - a.startsAtMs)
    .slice(0, 60)
    .map((s) => {
      const start = new Date(s.startsAt);
      const end = new Date(s.endsAt);
      return {
        id: s.id,
        dateKey: formatDateKeyInTz(start, DEFAULT_TIMEZONE),
        startTime: formatTimeInTz(start, DEFAULT_TIMEZONE),
        endTime: formatTimeInTz(end, DEFAULT_TIMEZONE),
        status: s.status,
        statusLabel: SESSION_STATUS_META[s.status].label,
        modality: s.modality,
      };
    });
}

// =============================================================================
// Prontuário Psicológico (CFP Res. 01/2009) — clinical_evolutions + addendums
// =============================================================================

export async function listPatientClinicalEvolutions(
  ctx: ClinicalActorContext,
  patientId: string,
  options?: { auditRead?: boolean },
  store: MentalistyStore = getStore(),
): Promise<ClinicalEvolutionItem[]> {
  await assertPatientInOrganization(ctx.organizationId, patientId, store);

  const rows = await store.listCollection<ClinicalEvolutionDoc>(
    `organizations/${ctx.organizationId}/clinical_evolutions`,
    [{ field: "patientId", value: patientId }],
  );

  const sorted = rows.sort((a, b) => {
    if (a.evolutionDate !== b.evolutionDate) {
      return b.evolutionDate.localeCompare(a.evolutionDate);
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  const hydrated: ClinicalEvolutionItem[] = await Promise.all(
    sorted.map(async (evo) => {
      const rawAddendums =
        evo.status === "FINALIZED"
          ? await store.listCollection<ClinicalEvolutionAddendumDoc>(
              `organizations/${ctx.organizationId}/clinical_evolutions/${evo.id}/addendums`,
            )
          : [];

      const addendums: ClinicalEvolutionAddendumItem[] = rawAddendums
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((ad) => ({
          id: ad.id,
          evolutionId: ad.evolutionId,
          authorUserId: ad.authorUserId,
          authorNameSnapshot: ad.authorNameSnapshot,
          authorCrpSnapshot: ad.authorCrpSnapshot,
          content: ad.content,
          contentSha256: ad.contentSha256,
          createdAt: ad.createdAt,
        }));

      return {
        id: evo.id,
        organizationId: evo.organizationId,
        patientId: evo.patientId,
        sessionId: evo.sessionId ?? null,
        authorUserId: evo.authorUserId,
        authorNameSnapshot: evo.authorNameSnapshot,
        authorCrpSnapshot: evo.authorCrpSnapshot ?? null,
        evolutionDate: evo.evolutionDate,
        recordType: evo.recordType,
        title: evo.title,
        procedures: evo.procedures ?? null,
        content: evo.content,
        status: evo.status,
        finalizedAt: evo.finalizedAt ?? null,
        contentSha256: evo.contentSha256 ?? null,
        createdAt: evo.createdAt,
        updatedAt: evo.updatedAt,
        addendums,
      };
    }),
  );

  if (options?.auditRead) {
    await auditLog(
      {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "CLINICAL_RECORD_VIEWED",
        resourceType: "patient",
        resourceId: patientId,
        metadata: {
          evolutionsCount: hydrated.length,
        },
      },
      store,
    );
  }

  return hydrated;
}

export async function createClinicalEvolutionDraft(
  ctx: ClinicalActorContext,
  rawInput: CreateEvolutionInput,
  store: MentalistyStore = getStore(),
): Promise<ClinicalEvolutionItem> {
  const input = createEvolutionSchema.parse(rawInput);
  await assertPatientInOrganization(ctx.organizationId, input.patientId, store);
  const validatedSessionId = await assertOptionalSessionForPatient(
    ctx.organizationId,
    input.patientId,
    input.sessionId,
    store,
  );

  const author = await resolveAuthorSnapshot(
    ctx.organizationId,
    ctx.userId,
    store,
  );
  const nowIso = new Date().toISOString();
  const id = createUuid();

  const resolvedTitle =
    input.title.trim() || CLINICAL_RECORD_TYPE_META[input.recordType].label;

  const doc: ClinicalEvolutionDoc = {
    id,
    organizationId: ctx.organizationId,
    patientId: input.patientId,
    sessionId: validatedSessionId,
    authorUserId: ctx.userId,
    authorNameSnapshot: author.name,
    authorCrpSnapshot: author.crp,
    evolutionDate: input.evolutionDate,
    recordType: input.recordType,
    title: resolvedTitle,
    procedures: input.procedures?.trim() || null,
    content: input.content,
    status: "DRAFT",
    finalizedAt: null,
    contentSha256: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await store.setDoc<ClinicalEvolutionDoc>(
    `organizations/${ctx.organizationId}/clinical_evolutions/${id}`,
    doc,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "EVOLUTION_CREATED",
      resourceType: "clinical_evolution",
      resourceId: id,
      metadata: {
        patientId: input.patientId,
        sessionId: validatedSessionId,
        recordType: input.recordType,
        status: "DRAFT",
      },
    },
    store,
  );

  return {
    ...doc,
    addendums: [],
  };
}

export async function updateClinicalEvolutionDraft(
  ctx: ClinicalActorContext,
  evolutionId: string,
  rawInput: UpdateEvolutionInput,
  options?: { skipAudit?: boolean },
  store: MentalistyStore = getStore(),
): Promise<ClinicalEvolutionItem> {
  assertValidUuid(evolutionId);
  const input = updateEvolutionSchema.parse(rawInput);

  const existing = await store.getDoc<ClinicalEvolutionDoc>(
    `organizations/${ctx.organizationId}/clinical_evolutions/${evolutionId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new ClinicalRecordNotFoundError();
  }
  if (existing.status === "FINALIZED") {
    throw new EvolutionLockedError();
  }

  let nextSessionId = existing.sessionId ?? null;
  if (input.sessionId !== undefined) {
    nextSessionId = await assertOptionalSessionForPatient(
      ctx.organizationId,
      existing.patientId,
      input.sessionId,
      store,
    );
  }

  const nowIso = new Date().toISOString();
  const nextRecordType = input.recordType ?? existing.recordType;
  const nextTitle =
    input.title !== undefined
      ? input.title.trim() || CLINICAL_RECORD_TYPE_META[nextRecordType].label
      : existing.title;
  const nextProcedures =
    input.procedures !== undefined
      ? input.procedures?.trim() || null
      : existing.procedures ?? null;

  const patch: Partial<ClinicalEvolutionDoc> = {
    sessionId: nextSessionId,
    evolutionDate: input.evolutionDate ?? existing.evolutionDate,
    recordType: nextRecordType,
    title: nextTitle,
    procedures: nextProcedures,
    content: input.content !== undefined ? input.content : existing.content,
    updatedAt: nowIso,
  };

  await store.updateDoc<ClinicalEvolutionDoc>(
    `organizations/${ctx.organizationId}/clinical_evolutions/${evolutionId}`,
    patch,
  );

  if (!options?.skipAudit) {
    await auditLog(
      {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "EVOLUTION_UPDATED",
        resourceType: "clinical_evolution",
        resourceId: evolutionId,
        metadata: {
          patientId: existing.patientId,
          recordType: nextRecordType,
          status: "DRAFT",
        },
      },
      store,
    );
  }

  return {
    ...existing,
    ...patch,
    addendums: [],
  };
}

export async function finalizeClinicalEvolution(
  ctx: ClinicalActorContext,
  evolutionId: string,
  store: MentalistyStore = getStore(),
): Promise<ClinicalEvolutionItem> {
  assertValidUuid(evolutionId);

  const existing = await store.getDoc<ClinicalEvolutionDoc>(
    `organizations/${ctx.organizationId}/clinical_evolutions/${evolutionId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new ClinicalRecordNotFoundError();
  }
  if (existing.status === "FINALIZED") {
    throw new EvolutionLockedError();
  }

  const trimmedContent = existing.content.trim();
  if (trimmedContent.length < 10) {
    throw new InvalidClinicalOperationError(
      "Escreva ao menos 10 caracteres no conteúdo clínico antes de finalizar a evolução.",
    );
  }

  const author = await resolveAuthorSnapshot(
    ctx.organizationId,
    ctx.userId,
    store,
  );
  const finalizedAt = new Date().toISOString();
  const canonical = buildEvolutionCanonicalString({
    organizationId: existing.organizationId,
    patientId: existing.patientId,
    evolutionDate: existing.evolutionDate,
    recordType: existing.recordType,
    title: existing.title,
    procedures: existing.procedures ?? null,
    content: trimmedContent,
    authorUserId: existing.authorUserId,
    authorCrpSnapshot: author.crp,
    finalizedAt,
  });
  const contentSha256 = await sha256Hex(canonical);

  const patch: Partial<ClinicalEvolutionDoc> = {
    content: trimmedContent,
    authorNameSnapshot: author.name,
    authorCrpSnapshot: author.crp,
    status: "FINALIZED",
    finalizedAt,
    contentSha256,
    updatedAt: finalizedAt,
  };

  await store.updateDoc<ClinicalEvolutionDoc>(
    `organizations/${ctx.organizationId}/clinical_evolutions/${evolutionId}`,
    patch,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "EVOLUTION_FINALIZED",
      resourceType: "clinical_evolution",
      resourceId: evolutionId,
      metadata: {
        patientId: existing.patientId,
        recordType: existing.recordType,
        authorCrpSnapshot: author.crp,
        contentSha256Prefix: contentSha256.slice(0, 12),
      },
    },
    store,
  );

  return {
    ...existing,
    ...patch,
    status: "FINALIZED",
    finalizedAt,
    contentSha256,
    authorNameSnapshot: author.name,
    authorCrpSnapshot: author.crp,
    content: trimmedContent,
    updatedAt: finalizedAt,
    addendums: [],
  };
}

export async function addClinicalEvolutionAddendum(
  ctx: ClinicalActorContext,
  evolutionId: string,
  rawInput: CreateAddendumInput,
  store: MentalistyStore = getStore(),
): Promise<ClinicalEvolutionAddendumItem> {
  assertValidUuid(evolutionId);
  const input = createAddendumSchema.parse(rawInput);

  const existing = await store.getDoc<ClinicalEvolutionDoc>(
    `organizations/${ctx.organizationId}/clinical_evolutions/${evolutionId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new ClinicalRecordNotFoundError();
  }
  if (existing.status !== "FINALIZED") {
    throw new InvalidClinicalOperationError(
      "Adendos só podem ser adicionados em evoluções já finalizadas. Edite o rascunho diretamente.",
    );
  }

  const author = await resolveAuthorSnapshot(
    ctx.organizationId,
    ctx.userId,
    store,
  );
  const id = createUuid();
  const createdAt = new Date().toISOString();
  const cleanContent = input.content.trim();
  const contentSha256 = await sha256Hex(
    buildAddendumCanonicalString({
      organizationId: ctx.organizationId,
      evolutionId,
      patientId: existing.patientId,
      authorUserId: ctx.userId,
      authorCrpSnapshot: author.crp,
      content: cleanContent,
      createdAt,
    }),
  );

  const addendumDoc: ClinicalEvolutionAddendumDoc = {
    id,
    organizationId: ctx.organizationId,
    evolutionId,
    patientId: existing.patientId,
    authorUserId: ctx.userId,
    authorNameSnapshot: author.name,
    authorCrpSnapshot: author.crp,
    content: cleanContent,
    contentSha256,
    createdAt,
  };

  await store.setDoc<ClinicalEvolutionAddendumDoc>(
    `organizations/${ctx.organizationId}/clinical_evolutions/${evolutionId}/addendums/${id}`,
    addendumDoc,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "EVOLUTION_ADDENDUM_ADDED",
      resourceType: "clinical_evolution_addendum",
      resourceId: id,
      metadata: {
        evolutionId,
        patientId: existing.patientId,
        authorCrpSnapshot: author.crp,
        contentSha256Prefix: contentSha256.slice(0, 12),
      },
    },
    store,
  );

  return {
    id: addendumDoc.id,
    evolutionId: addendumDoc.evolutionId,
    authorUserId: addendumDoc.authorUserId,
    authorNameSnapshot: addendumDoc.authorNameSnapshot,
    authorCrpSnapshot: addendumDoc.authorCrpSnapshot,
    content: addendumDoc.content,
    contentSha256: addendumDoc.contentSha256,
    createdAt: addendumDoc.createdAt,
  };
}

// =============================================================================
// Registro Documental — Anotações Privadas (Physically Separated Collection)
// =============================================================================

export async function listPatientPrivateNotes(
  ctx: ClinicalActorContext,
  patientId: string,
  options?: { includeArchived?: boolean; auditRead?: boolean },
  store: MentalistyStore = getStore(),
): Promise<PrivateNoteItem[]> {
  await assertPatientInOrganization(ctx.organizationId, patientId, store);

  // IMPORTANT: Filter by authorUserId in the Firestore query itself so it satisfies
  // `allow list: if isOrgMember(orgId) && resource.data.authorUserId == request.auth.uid`
  const rows = await store.listCollection<PrivateNoteDoc>(
    `organizations/${ctx.organizationId}/private_notes`,
    [{ field: "authorUserId", value: ctx.userId }],
  );

  const filtered = rows
    .filter(
      (n) =>
        n.patientId === patientId &&
        n.authorUserId === ctx.userId &&
        (options?.includeArchived ? true : !n.archivedAt),
    )
    .sort((a, b) => {
      if (a.noteDate !== b.noteDate) {
        return b.noteDate.localeCompare(a.noteDate);
      }
      return b.createdAt.localeCompare(a.createdAt);
    })
    .map((n) => ({
      id: n.id,
      organizationId: n.organizationId,
      patientId: n.patientId,
      sessionId: n.sessionId ?? null,
      authorUserId: n.authorUserId,
      noteDate: n.noteDate,
      title: n.title,
      content: n.content,
      tags: Array.isArray(n.tags) ? n.tags : [],
      archivedAt: n.archivedAt ?? null,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
    }));

  if (options?.auditRead) {
    await auditLog(
      {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "PRIVATE_NOTE_VIEWED",
        resourceType: "patient",
        resourceId: patientId,
        metadata: {
          notesCount: filtered.length,
        },
      },
      store,
    );
  }

  return filtered;
}

export async function createPrivateNote(
  ctx: ClinicalActorContext,
  rawInput: CreatePrivateNoteInput,
  store: MentalistyStore = getStore(),
): Promise<PrivateNoteItem> {
  const input = createPrivateNoteSchema.parse(rawInput);
  await assertPatientInOrganization(ctx.organizationId, input.patientId, store);
  const validatedSessionId = await assertOptionalSessionForPatient(
    ctx.organizationId,
    input.patientId,
    input.sessionId,
    store,
  );

  const id = createUuid();
  const nowIso = new Date().toISOString();
  const tags = normalizeTags(input.tags);

  const doc: PrivateNoteDoc = {
    id,
    organizationId: ctx.organizationId,
    patientId: input.patientId,
    sessionId: validatedSessionId,
    authorUserId: ctx.userId,
    noteDate: input.noteDate,
    title: input.title.trim() || "Anotação privada",
    content: input.content,
    tags,
    archivedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await store.setDoc<PrivateNoteDoc>(
    `organizations/${ctx.organizationId}/private_notes/${id}`,
    doc,
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "PRIVATE_NOTE_CREATED",
      resourceType: "private_note",
      resourceId: id,
      metadata: {
        patientId: input.patientId,
        sessionId: validatedSessionId,
        tagsCount: tags.length,
      },
    },
    store,
  );

  return doc;
}

export async function updatePrivateNote(
  ctx: ClinicalActorContext,
  noteId: string,
  rawInput: UpdatePrivateNoteInput,
  options?: { skipAudit?: boolean },
  store: MentalistyStore = getStore(),
): Promise<PrivateNoteItem> {
  assertValidUuid(noteId);
  const input = updatePrivateNoteSchema.parse(rawInput);

  const existing = await store.getDoc<PrivateNoteDoc>(
    `organizations/${ctx.organizationId}/private_notes/${noteId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new ClinicalRecordNotFoundError(
      "Anotação privada não encontrada neste consultório.",
    );
  }
  if (existing.authorUserId !== ctx.userId) {
    throw new PrivateNoteAccessError();
  }

  let nextSessionId = existing.sessionId ?? null;
  if (input.sessionId !== undefined) {
    nextSessionId = await assertOptionalSessionForPatient(
      ctx.organizationId,
      existing.patientId,
      input.sessionId,
      store,
    );
  }

  const nowIso = new Date().toISOString();
  const nextTags =
    input.tags !== undefined ? normalizeTags(input.tags) : existing.tags ?? [];
  const nextTitle =
    input.title !== undefined
      ? input.title.trim() || "Anotação privada"
      : existing.title;

  const patch: Partial<PrivateNoteDoc> = {
    sessionId: nextSessionId,
    noteDate: input.noteDate ?? existing.noteDate,
    title: nextTitle,
    content: input.content !== undefined ? input.content : existing.content,
    tags: nextTags,
    updatedAt: nowIso,
  };

  await store.updateDoc<PrivateNoteDoc>(
    `organizations/${ctx.organizationId}/private_notes/${noteId}`,
    patch,
  );

  if (!options?.skipAudit) {
    await auditLog(
      {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "PRIVATE_NOTE_UPDATED",
        resourceType: "private_note",
        resourceId: noteId,
        metadata: {
          patientId: existing.patientId,
          tagsCount: nextTags.length,
        },
      },
      store,
    );
  }

  return {
    ...existing,
    ...patch,
    tags: nextTags,
  };
}

export async function archivePrivateNote(
  ctx: ClinicalActorContext,
  noteId: string,
  archived: boolean,
  store: MentalistyStore = getStore(),
): Promise<PrivateNoteItem> {
  assertValidUuid(noteId);

  const existing = await store.getDoc<PrivateNoteDoc>(
    `organizations/${ctx.organizationId}/private_notes/${noteId}`,
  );
  if (!existing || existing.organizationId !== ctx.organizationId) {
    throw new ClinicalRecordNotFoundError(
      "Anotação privada não encontrada neste consultório.",
    );
  }
  if (existing.authorUserId !== ctx.userId) {
    throw new PrivateNoteAccessError();
  }

  const nowIso = new Date().toISOString();
  const archivedAt = archived ? nowIso : null;

  await store.updateDoc<PrivateNoteDoc>(
    `organizations/${ctx.organizationId}/private_notes/${noteId}`,
    {
      archivedAt,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "PRIVATE_NOTE_ARCHIVED",
      resourceType: "private_note",
      resourceId: noteId,
      metadata: {
        patientId: existing.patientId,
        archived,
      },
    },
    store,
  );

  return {
    ...existing,
    archivedAt,
    updatedAt: nowIso,
  };
}

// =============================================================================
// Official Prontuário Export (CFP Res. 01/2009) — EXCLUDES Private Notes & Drafts
// =============================================================================

export async function buildProntuarioExport(
  ctx: ClinicalActorContext,
  patientId: string,
  options?: { includeAnamnesis?: boolean },
  store: MentalistyStore = getStore(),
): Promise<ProntuarioExportDocument> {
  const patient = await assertPatientInOrganization(
    ctx.organizationId,
    patientId,
    store,
  );

  const [orgDoc, settingsDoc, anamnesisDoc, author, allEvolutions] =
    await Promise.all([
      store.getDoc<OrganizationDoc>(`organizations/${ctx.organizationId}`),
      store.getDoc<OrganizationSettingsDoc>(
        `organizations/${ctx.organizationId}/settings/default`,
      ),
      options?.includeAnamnesis
        ? store.getDoc<PatientAnamnesisDoc>(
            `organizations/${ctx.organizationId}/anamneses/${patientId}`,
          )
        : Promise.resolve(null),
      resolveAuthorSnapshot(ctx.organizationId, ctx.userId, store),
      listPatientClinicalEvolutions(ctx, patientId, { auditRead: false }, store),
    ]);

  // Strictly include ONLY FINALIZED evolutions (chronological order for official record)
  const finalizedEvolutions = allEvolutions
    .filter((e) => e.status === "FINALIZED")
    .sort((a, b) => {
      if (a.evolutionDate !== b.evolutionDate) {
        return a.evolutionDate.localeCompare(b.evolutionDate);
      }
      return a.createdAt.localeCompare(b.createdAt);
    });

  const excludedDraftCount = allEvolutions.length - finalizedEvolutions.length;

  let anamnesisExport: Array<{ question: string; answer: string }> | null = null;
  if (options?.includeAnamnesis && anamnesisDoc) {
    // CFP historical integrity: prioritize the patient's own questionsSnapshot
    const schema =
      anamnesisDoc.questionsSnapshot && anamnesisDoc.questionsSnapshot.length > 0
        ? anamnesisDoc.questionsSnapshot
        : (settingsDoc?.defaultAnamnesisSchema ?? []);
    const pairs: Array<{ question: string; answer: string }> = [];
    for (const q of schema) {
      const ans = anamnesisDoc.answers[q.id]?.trim();
      if (ans) {
        pairs.push({ question: q.label, answer: ans });
      }
    }
    if (pairs.length > 0) {
      anamnesisExport = pairs;
    }
  }

  const exportedAt = new Date().toISOString();

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "PRONTUARIO_EXPORTED",
      resourceType: "patient",
      resourceId: patientId,
      metadata: {
        finalizedEvolutionsCount: finalizedEvolutions.length,
        excludedDraftCount,
        includeAnamnesis: Boolean(anamnesisExport),
        privateNotesExcluded: true,
      },
    },
    store,
  );

  return {
    exportedAt,
    organizationName: orgDoc?.name ?? "Consultório de Psicologia",
    psychologistName: author.name,
    psychologistCrp: author.crp,
    patient: {
      id: patient.id,
      fullName: patient.fullName,
      socialName: patient.socialName,
      birthDate: patient.birthDate,
      lgpdConsentAt: patient.lgpdConsentAt,
      lgpdConsentVersion: patient.lgpdConsentVersion,
    },
    anamnesis: anamnesisExport,
    evolutions: finalizedEvolutions,
    excludedDraftCount,
    privateNotesExcludedNotice:
      "Anotações Privadas (Registro Documental — Res. CFP nº 01/2009) e rascunhos não finalizados são fisicamente excluídos deste Prontuário Psicológico.",
  };
}

// =============================================================================
// Dashboard Clinical Summary Metrics
// =============================================================================

export interface ClinicalDashboardMetrics {
  finalizedEvolutionsCount: number;
  draftEvolutionsCount: number;
  privateNotesCount: number;
}

export async function getClinicalDashboardMetrics(
  ctx: ClinicalActorContext,
  store: MentalistyStore = getStore(),
): Promise<ClinicalDashboardMetrics> {
  const [evolutions, privateNotes] = await Promise.all([
    store.listCollection<ClinicalEvolutionDoc>(
      `organizations/${ctx.organizationId}/clinical_evolutions`,
    ),
    store.listCollection<PrivateNoteDoc>(
      `organizations/${ctx.organizationId}/private_notes`,
      [{ field: "authorUserId", value: ctx.userId }],
    ),
  ]);

  let finalizedEvolutionsCount = 0;
  let draftEvolutionsCount = 0;
  for (const evo of evolutions) {
    if (evo.status === "FINALIZED") finalizedEvolutionsCount++;
    else draftEvolutionsCount++;
  }

  const privateNotesCount = privateNotes.filter((n) => !n.archivedAt).length;

  return {
    finalizedEvolutionsCount,
    draftEvolutionsCount,
    privateNotesCount,
  };
}

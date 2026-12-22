import crypto from "node:crypto";
import { auditLog } from "@/lib/audit";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  OrganizationSettingsDoc,
  PatientDoc,
  RecurrenceRuleDoc,
  SessionDoc,
} from "@/lib/firebase/types";
import { parseBrlToCents } from "@/lib/validators";
import {
  addDaysToDateKey,
  DEFAULT_TIMEZONE,
  expandRecurrenceDateKeys,
  formatDateBrInTz,
  formatDateKeyInTz,
  formatTimeInTz,
  getDayOfWeekFromDateKey,
  getUtcRangeForDateKeys,
  getWeekStartMonday,
  parseLocalDateTimeToUtc,
  rangesOverlap,
} from "./date-utils";
import {
  ACTIVE_OCCUPYING_STATUSES,
  type CreateSessionInput,
  type RescheduleSessionInput,
  type SessionStatus,
  type UpdateSessionInput,
} from "./validators";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SchedulingActorContext {
  userId: string;
  organizationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class SessionNotFoundError extends Error {
  constructor(message = "Sessão não encontrada neste consultório.") {
    super(message);
    this.name = "SessionNotFoundError";
  }
}

export class ScheduleConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleConflictError";
  }
}

export class InvalidSessionOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidSessionOperationError";
  }
}

function assertValidUuid(id: string): void {
  if (!UUID_REGEX.test(id)) {
    throw new SessionNotFoundError();
  }
}

async function assertNoScheduleConflicts(
  params: {
    organizationId: string;
    psychologistId: string;
    slots: Array<{ startsAt: Date; endsAt: Date }>;
    excludeSessionIds?: string[];
  },
  store: MentalistyStore,
): Promise<void> {
  if (params.slots.length === 0) return;

  const exclude = new Set(params.excludeSessionIds ?? []);
  const [allSessions, allPatients] = await Promise.all([
    store.listCollection<SessionDoc>(
      `organizations/${params.organizationId}/sessions`,
    ),
    store.listCollection<PatientDoc>(
      `organizations/${params.organizationId}/patients`,
    ),
  ]);

  const patientNameById = new Map(allPatients.map((p) => [p.id, p.fullName]));

  const activeForPsych = allSessions.filter(
    (s) =>
      s.psychologistId === params.psychologistId &&
      ACTIVE_OCCUPYING_STATUSES.has(s.status) &&
      !exclude.has(s.id),
  );

  for (const slot of params.slots) {
    const clash = activeForPsych.find((row) =>
      rangesOverlap(
        slot.startsAt,
        slot.endsAt,
        new Date(row.startsAt),
        new Date(row.endsAt),
      ),
    );
    if (clash) {
      const clashStart = new Date(clash.startsAt);
      const dateBr = formatDateBrInTz(clashStart);
      const timeBr = formatTimeInTz(clashStart);
      const patientName = patientNameById.get(clash.patientId) ?? "outro paciente";
      throw new ScheduleConflictError(
        `Conflito de horário em ${dateBr} às ${timeBr} com a sessão de ${patientName}.`,
      );
    }
  }
}

export interface AgendaSessionItem {
  id: string;
  patientId: string;
  patientName: string;
  patientSocialName: string | null;
  patientPhoneWhatsapp: string | null;
  recurrenceRuleId: string | null;
  recurrenceFrequency: "WEEKLY" | "BIWEEKLY" | null;
  startsAt: string;
  endsAt: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  durationMin: number;
  modality: "ONLINE" | "IN_PERSON";
  telehealthUrl: string | null;
  status: SessionStatus;
  priceCents: number;
  rescheduledToSessionId: string | null;
  whatsappReminderSentAt: string | null;
}

export async function listSessionsInRange(
  organizationId: string,
  range: { from: Date; to: Date },
  store: MentalistyStore = getStore(),
): Promise<AgendaSessionItem[]> {
  const fromMs = range.from.getTime();
  const toMs = range.to.getTime();

  const [allSessions, allPatients] = await Promise.all([
    store.listCollection<SessionDoc>(
      `organizations/${organizationId}/sessions`,
    ),
    store.listCollection<PatientDoc>(
      `organizations/${organizationId}/patients`,
    ),
  ]);

  const patientMap = new Map(allPatients.map((p) => [p.id, p]));

  return allSessions
    .filter((row) => row.startsAtMs >= fromMs && row.startsAtMs < toMs)
    .sort((a, b) => a.startsAtMs - b.startsAtMs)
    .map((row) => {
      const patient = patientMap.get(row.patientId);
      const startsAtDate = new Date(row.startsAt);
      const endsAtDate = new Date(row.endsAt);
      return {
        id: row.id,
        patientId: row.patientId,
        patientName: patient?.fullName ?? "Paciente",
        patientSocialName: patient?.socialName ?? null,
        patientPhoneWhatsapp: patient?.phoneWhatsapp ?? null,
        recurrenceRuleId: row.recurrenceRuleId,
        recurrenceFrequency: row.recurrenceFrequency ?? null,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        dateKey: formatDateKeyInTz(startsAtDate, DEFAULT_TIMEZONE),
        startTime: formatTimeInTz(startsAtDate, DEFAULT_TIMEZONE),
        endTime: formatTimeInTz(endsAtDate, DEFAULT_TIMEZONE),
        durationMin: Math.max(
          15,
          Math.round((endsAtDate.getTime() - startsAtDate.getTime()) / 60_000),
        ),
        modality: row.modality,
        telehealthUrl: row.telehealthUrl,
        status: row.status,
        priceCents: row.priceCents,
        rescheduledToSessionId: row.rescheduledToSessionId,
        whatsappReminderSentAt: row.whatsappReminderSentAt,
      };
    });
}

export interface SelectablePatientOption {
  id: string;
  fullName: string;
  socialName: string | null;
  phoneWhatsapp: string | null;
  defaultModality: "ONLINE" | "IN_PERSON";
  defaultSessionPriceCents: number | null;
  telehealthUrl: string | null;
}

export async function listSelectablePatientsForAgenda(
  organizationId: string,
  store: MentalistyStore = getStore(),
): Promise<SelectablePatientOption[]> {
  const rows = await store.listCollection<PatientDoc>(
    `organizations/${organizationId}/patients`,
  );

  return rows
    .filter((p) => p.status !== "ARCHIVED")
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"))
    .map((p) => ({
      id: p.id,
      fullName: p.fullName,
      socialName: p.socialName,
      phoneWhatsapp: p.phoneWhatsapp,
      defaultModality: p.defaultModality,
      defaultSessionPriceCents: p.defaultSessionPriceCents,
      telehealthUrl: p.telehealthUrl,
    }));
}

export async function getAgendaDashboardSummary(
  organizationId: string,
  referenceDateKey = formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE),
  store: MentalistyStore = getStore(),
): Promise<{
  todayDateKey: string;
  todaySessions: AgendaSessionItem[];
  weekTotalCount: number;
  weekConfirmedOrCompletedCount: number;
}> {
  const weekStart = getWeekStartMonday(referenceDateKey);
  const weekEnd = addDaysToDateKey(weekStart, 6);
  const weekRange = getUtcRangeForDateKeys(weekStart, weekEnd);

  const weekSessions = await listSessionsInRange(organizationId, weekRange, store);
  const activeWeekSessions = weekSessions.filter(
    (s) => s.status !== "CANCELED" && s.status !== "RESCHEDULED",
  );
  const todaySessions = activeWeekSessions.filter(
    (s) => s.dateKey === referenceDateKey,
  );
  const weekConfirmedOrCompletedCount = activeWeekSessions.filter(
    (s) => s.status === "CONFIRMED" || s.status === "COMPLETED",
  ).length;

  return {
    todayDateKey: referenceDateKey,
    todaySessions,
    weekTotalCount: activeWeekSessions.length,
    weekConfirmedOrCompletedCount,
  };
}

export async function createSessionOrSeries(
  ctx: SchedulingActorContext,
  input: CreateSessionInput,
  store: MentalistyStore = getStore(),
): Promise<{
  sessionIds: string[];
  recurrenceRuleId: string | null;
  createdCount: number;
}> {
  const patientDoc = await store.getDoc<PatientDoc>(
    `organizations/${ctx.organizationId}/patients/${input.patientId}`,
  );
  if (!patientDoc || patientDoc.organizationId !== ctx.organizationId) {
    throw new InvalidSessionOperationError(
      "Paciente não encontrado neste consultório.",
    );
  }
  if (patientDoc.status === "ARCHIVED") {
    throw new InvalidSessionOperationError(
      "Não é possível agendar sessão para um paciente arquivado. Reative a ficha primeiro.",
    );
  }

  const orgSettingsDoc = await store.getDoc<OrganizationSettingsDoc>(
    `organizations/${ctx.organizationId}/settings/default`,
  );

  const resolvedTelehealthUrl =
    input.modality === "ONLINE"
      ? input.telehealthUrl?.trim() ||
        patientDoc.telehealthUrl ||
        orgSettingsDoc?.defaultTelehealthUrl ||
        null
      : null;

  const priceCents = parseBrlToCents(input.priceBrl);
  const dateKeys = expandRecurrenceDateKeys({
    startDateKey: input.date,
    frequency: input.recurrence,
    occurrencesCount: input.occurrencesCount,
    endsOn: input.endsOn || undefined,
  });

  if (dateKeys.length === 0) {
    throw new InvalidSessionOperationError(
      "Nenhuma data válida encontrada para a recorrência informada.",
    );
  }

  const slots = dateKeys.map((dk) => {
    const startsAt = parseLocalDateTimeToUtc(dk, input.startTime);
    const endsAt = new Date(startsAt.getTime() + input.durationMin * 60_000);
    return { startsAt, endsAt };
  });

  await assertNoScheduleConflicts(
    {
      organizationId: ctx.organizationId,
      psychologistId: ctx.userId,
      slots,
    },
    store,
  );

  const nowIso = new Date().toISOString();
  let recurrenceRuleId: string | null = null;
  let recurrenceFrequency: "WEEKLY" | "BIWEEKLY" | null = null;

  if (input.recurrence !== "NONE" && slots.length > 1) {
    recurrenceRuleId = crypto.randomUUID();
    recurrenceFrequency = input.recurrence;
    await store.setDoc<RecurrenceRuleDoc>(
      `organizations/${ctx.organizationId}/recurrence_rules/${recurrenceRuleId}`,
      {
        id: recurrenceRuleId,
        organizationId: ctx.organizationId,
        patientId: input.patientId,
        psychologistId: ctx.userId,
        frequency: input.recurrence,
        dayOfWeek: getDayOfWeekFromDateKey(input.date),
        startTimeLocal: `${input.startTime}:00`,
        durationMin: input.durationMin,
        startsOn: input.date,
        endsOn: input.endsOn || dateKeys[dateKeys.length - 1],
        occurrencesCount: slots.length,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    );
  }

  const sessionIds: string[] = [];
  for (const slot of slots) {
    const id = crypto.randomUUID();
    sessionIds.push(id);
    await store.setDoc<SessionDoc>(
      `organizations/${ctx.organizationId}/sessions/${id}`,
      {
        id,
        organizationId: ctx.organizationId,
        patientId: input.patientId,
        psychologistId: ctx.userId,
        recurrenceRuleId,
        recurrenceFrequency,
        billingPackageId: null,
        startsAt: slot.startsAt.toISOString(),
        startsAtMs: slot.startsAt.getTime(),
        endsAt: slot.endsAt.toISOString(),
        endsAtMs: slot.endsAt.getTime(),
        modality: input.modality,
        telehealthUrl: resolvedTelehealthUrl,
        status: "SCHEDULED",
        priceCents,
        rescheduledToSessionId: null,
        whatsappReminderSentAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    );
  }

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: recurrenceRuleId ? "RECURRENCE_CREATED" : "SESSION_CREATED",
      resourceType: recurrenceRuleId ? "recurrence_rule" : "session",
      resourceId: recurrenceRuleId ?? sessionIds[0],
      metadata: {
        patientId: input.patientId,
        frequency: input.recurrence,
        createdCount: sessionIds.length,
        modality: input.modality,
        durationMin: input.durationMin,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    store,
  );

  return {
    sessionIds,
    recurrenceRuleId,
    createdCount: sessionIds.length,
  };
}

export async function updateSession(
  ctx: SchedulingActorContext,
  sessionId: string,
  input: UpdateSessionInput,
  store: MentalistyStore = getStore(),
): Promise<{ updatedCount: number }> {
  assertValidUuid(sessionId);

  const target = await store.getDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${sessionId}`,
  );
  if (!target) {
    throw new SessionNotFoundError();
  }

  const newStartsAt = parseLocalDateTimeToUtc(input.date, input.startTime);
  const newEndsAt = new Date(newStartsAt.getTime() + input.durationMin * 60_000);
  const priceCents = parseBrlToCents(input.priceBrl);
  const telehealthUrl =
    input.modality === "ONLINE" ? input.telehealthUrl?.trim() || null : null;
  const nowIso = new Date().toISOString();

  if (input.scope === "SINGLE" || !target.recurrenceRuleId) {
    await assertNoScheduleConflicts(
      {
        organizationId: ctx.organizationId,
        psychologistId: target.psychologistId,
        slots: [{ startsAt: newStartsAt, endsAt: newEndsAt }],
        excludeSessionIds: [target.id],
      },
      store,
    );

    await store.updateDoc<SessionDoc>(
      `organizations/${ctx.organizationId}/sessions/${target.id}`,
      {
        startsAt: newStartsAt.toISOString(),
        startsAtMs: newStartsAt.getTime(),
        endsAt: newEndsAt.toISOString(),
        endsAtMs: newEndsAt.getTime(),
        modality: input.modality,
        telehealthUrl,
        priceCents,
        updatedAt: nowIso,
      },
    );

    await auditLog(
      {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "SESSION_UPDATED",
        resourceType: "session",
        resourceId: target.id,
        metadata: { scope: "SINGLE", modality: input.modality },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      store,
    );

    return { updatedCount: 1 };
  }

  const allOrgSessions = await store.listCollection<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions`,
  );
  const following = allOrgSessions
    .filter(
      (row) =>
        row.recurrenceRuleId === target.recurrenceRuleId &&
        row.startsAtMs >= target.startsAtMs &&
        (row.status === "SCHEDULED" || row.status === "CONFIRMED"),
    )
    .sort((a, b) => a.startsAtMs - b.startsAtMs);

  const deltaMs = newStartsAt.getTime() - target.startsAtMs;
  const planned = following.map((row) => {
    const shiftedStart = new Date(row.startsAtMs + deltaMs);
    const shiftedEnd = new Date(
      shiftedStart.getTime() + input.durationMin * 60_000,
    );
    return { id: row.id, startsAt: shiftedStart, endsAt: shiftedEnd };
  });

  await assertNoScheduleConflicts(
    {
      organizationId: ctx.organizationId,
      psychologistId: target.psychologistId,
      slots: planned.map((p) => ({ startsAt: p.startsAt, endsAt: p.endsAt })),
      excludeSessionIds: planned.map((p) => p.id),
    },
    store,
  );

  for (const item of planned) {
    await store.updateDoc<SessionDoc>(
      `organizations/${ctx.organizationId}/sessions/${item.id}`,
      {
        startsAt: item.startsAt.toISOString(),
        startsAtMs: item.startsAt.getTime(),
        endsAt: item.endsAt.toISOString(),
        endsAtMs: item.endsAt.getTime(),
        modality: input.modality,
        telehealthUrl,
        priceCents,
        updatedAt: nowIso,
      },
    );
  }

  await store.updateDoc<RecurrenceRuleDoc>(
    `organizations/${ctx.organizationId}/recurrence_rules/${target.recurrenceRuleId}`,
    {
      dayOfWeek: getDayOfWeekFromDateKey(input.date),
      startTimeLocal: `${input.startTime}:00`,
      durationMin: input.durationMin,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "SESSION_UPDATED",
      resourceType: "recurrence_rule",
      resourceId: target.recurrenceRuleId,
      metadata: {
        scope: "THIS_AND_FOLLOWING",
        updatedCount: planned.length,
        modality: input.modality,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    store,
  );

  return { updatedCount: planned.length };
}

export async function changeSessionStatus(
  ctx: SchedulingActorContext,
  sessionId: string,
  nextStatus: SessionStatus,
  store: MentalistyStore = getStore(),
): Promise<void> {
  assertValidUuid(sessionId);

  const existing = await store.getDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${sessionId}`,
  );
  if (!existing) {
    throw new SessionNotFoundError();
  }

  await store.updateDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${sessionId}`,
    {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "SESSION_STATUS_CHANGED",
      resourceType: "session",
      resourceId: sessionId,
      metadata: {
        previousStatus: existing.status,
        newStatus: nextStatus,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    store,
  );
}

export async function rescheduleSession(
  ctx: SchedulingActorContext,
  sessionId: string,
  input: RescheduleSessionInput,
  store: MentalistyStore = getStore(),
): Promise<{ newSessionId: string }> {
  assertValidUuid(sessionId);

  const original = await store.getDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${sessionId}`,
  );
  if (!original) {
    throw new SessionNotFoundError();
  }
  if (original.status === "COMPLETED") {
    throw new InvalidSessionOperationError(
      "Não é possível remarcar uma sessão já marcada como realizada.",
    );
  }

  const originalDurationMin = Math.max(
    15,
    Math.round((original.endsAtMs - original.startsAtMs) / 60_000),
  );
  const durationMin = input.durationMin ?? originalDurationMin;
  const modality = input.modality ?? original.modality;
  const telehealthUrl =
    modality === "ONLINE"
      ? input.telehealthUrl?.trim() || original.telehealthUrl
      : null;

  const newStartsAt = parseLocalDateTimeToUtc(
    input.newDate,
    input.newStartTime,
  );
  const newEndsAt = new Date(newStartsAt.getTime() + durationMin * 60_000);

  await assertNoScheduleConflicts(
    {
      organizationId: ctx.organizationId,
      psychologistId: original.psychologistId,
      slots: [{ startsAt: newStartsAt, endsAt: newEndsAt }],
      excludeSessionIds: [original.id],
    },
    store,
  );

  const nowIso = new Date().toISOString();
  const newSessionId = crypto.randomUUID();

  await store.setDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${newSessionId}`,
    {
      id: newSessionId,
      organizationId: original.organizationId,
      patientId: original.patientId,
      psychologistId: original.psychologistId,
      recurrenceRuleId: original.recurrenceRuleId,
      recurrenceFrequency: original.recurrenceFrequency,
      billingPackageId: original.billingPackageId,
      startsAt: newStartsAt.toISOString(),
      startsAtMs: newStartsAt.getTime(),
      endsAt: newEndsAt.toISOString(),
      endsAtMs: newEndsAt.getTime(),
      modality,
      telehealthUrl,
      status: "SCHEDULED",
      priceCents: original.priceCents,
      rescheduledToSessionId: null,
      whatsappReminderSentAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  );

  await store.updateDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${original.id}`,
    {
      status: "RESCHEDULED",
      rescheduledToSessionId: newSessionId,
      updatedAt: nowIso,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "SESSION_RESCHEDULED",
      resourceType: "session",
      resourceId: original.id,
      metadata: {
        newSessionId,
        newDate: input.newDate,
        newStartTime: input.newStartTime,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    store,
  );

  return { newSessionId };
}

export async function cancelSession(
  ctx: SchedulingActorContext,
  sessionId: string,
  scope: "SINGLE" | "THIS_AND_FOLLOWING",
  store: MentalistyStore = getStore(),
): Promise<{ canceledCount: number }> {
  assertValidUuid(sessionId);

  const target = await store.getDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${sessionId}`,
  );
  if (!target) {
    throw new SessionNotFoundError();
  }

  const nowIso = new Date().toISOString();

  if (scope === "SINGLE" || !target.recurrenceRuleId) {
    await store.updateDoc<SessionDoc>(
      `organizations/${ctx.organizationId}/sessions/${target.id}`,
      { status: "CANCELED", updatedAt: nowIso },
    );

    await auditLog(
      {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "SESSION_CANCELED",
        resourceType: "session",
        resourceId: target.id,
        metadata: { scope: "SINGLE" },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      store,
    );

    return { canceledCount: 1 };
  }

  const allOrgSessions = await store.listCollection<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions`,
  );
  const toCancel = allOrgSessions.filter(
    (row) =>
      row.recurrenceRuleId === target.recurrenceRuleId &&
      row.startsAtMs >= target.startsAtMs &&
      (row.status === "SCHEDULED" || row.status === "CONFIRMED"),
  );

  for (const row of toCancel) {
    await store.updateDoc<SessionDoc>(
      `organizations/${ctx.organizationId}/sessions/${row.id}`,
      { status: "CANCELED", updatedAt: nowIso },
    );
  }

  await store.updateDoc<RecurrenceRuleDoc>(
    `organizations/${ctx.organizationId}/recurrence_rules/${target.recurrenceRuleId}`,
    { isActive: false, updatedAt: nowIso },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "SESSION_CANCELED",
      resourceType: "recurrence_rule",
      resourceId: target.recurrenceRuleId,
      metadata: {
        scope: "THIS_AND_FOLLOWING",
        canceledCount: toCancel.length,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    store,
  );

  return { canceledCount: toCancel.length };
}

export async function markWhatsAppReminderSent(
  ctx: SchedulingActorContext,
  sessionId: string,
  store: MentalistyStore = getStore(),
): Promise<{ sentAt: Date }> {
  assertValidUuid(sessionId);

  const existing = await store.getDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${sessionId}`,
  );
  if (!existing) {
    throw new SessionNotFoundError();
  }

  const sentAt = new Date();
  await store.updateDoc<SessionDoc>(
    `organizations/${ctx.organizationId}/sessions/${sessionId}`,
    {
      whatsappReminderSentAt: sentAt.toISOString(),
      updatedAt: sentAt.toISOString(),
    },
  );

  return { sentAt };
}

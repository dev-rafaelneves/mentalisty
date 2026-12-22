import crypto from "node:crypto";
import { and, asc, eq, gte, inArray, lt, ne, notInArray } from "drizzle-orm";
import { auditLog } from "@/lib/audit";
import { getDb, type MentalistyDb } from "@/lib/db";
import {
  organizationSettings,
  patients,
  recurrenceRules,
  sessions,
} from "@/lib/db/schema";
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

const OCCUPYING_STATUS_ARRAY: SessionStatus[] = [
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "NO_SHOW_CHARGED",
  "NO_SHOW_WAIVED",
];

async function assertNoScheduleConflicts(
  params: {
    organizationId: string;
    psychologistId: string;
    slots: Array<{ startsAt: Date; endsAt: Date }>;
    excludeSessionIds?: string[];
  },
  db: MentalistyDb,
): Promise<void> {
  if (params.slots.length === 0) return;

  let minStart = params.slots[0].startsAt;
  let maxEnd = params.slots[0].endsAt;
  for (const slot of params.slots) {
    if (slot.startsAt < minStart) minStart = slot.startsAt;
    if (slot.endsAt > maxEnd) maxEnd = slot.endsAt;
  }

  const conditions = [
    eq(sessions.organizationId, params.organizationId),
    eq(sessions.psychologistId, params.psychologistId),
    inArray(sessions.status, OCCUPYING_STATUS_ARRAY),
    lt(sessions.startsAt, maxEnd),
    gte(sessions.endsAt, minStart),
  ];

  if (params.excludeSessionIds && params.excludeSessionIds.length > 0) {
    conditions.push(notInArray(sessions.id, params.excludeSessionIds));
  }

  const existing = await db
    .select({
      id: sessions.id,
      startsAt: sessions.startsAt,
      endsAt: sessions.endsAt,
      patientName: patients.fullName,
    })
    .from(sessions)
    .innerJoin(patients, eq(sessions.patientId, patients.id))
    .where(and(...conditions));

  for (const slot of params.slots) {
    const clash = existing.find((row) =>
      rangesOverlap(slot.startsAt, slot.endsAt, row.startsAt, row.endsAt),
    );
    if (clash) {
      const dateBr = formatDateBrInTz(clash.startsAt);
      const timeBr = formatTimeInTz(clash.startsAt);
      throw new ScheduleConflictError(
        `Conflito de horário em ${dateBr} às ${timeBr} com a sessão de ${clash.patientName}.`,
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
  db: MentalistyDb = getDb(),
): Promise<AgendaSessionItem[]> {
  const rows = await db
    .select({
      id: sessions.id,
      patientId: sessions.patientId,
      patientName: patients.fullName,
      patientSocialName: patients.socialName,
      patientPhoneWhatsapp: patients.phoneWhatsapp,
      recurrenceRuleId: sessions.recurrenceRuleId,
      recurrenceFrequency: recurrenceRules.frequency,
      startsAt: sessions.startsAt,
      endsAt: sessions.endsAt,
      modality: sessions.modality,
      telehealthUrl: sessions.telehealthUrl,
      status: sessions.status,
      priceCents: sessions.priceCents,
      rescheduledToSessionId: sessions.rescheduledToSessionId,
      whatsappReminderSentAt: sessions.whatsappReminderSentAt,
    })
    .from(sessions)
    .innerJoin(patients, eq(sessions.patientId, patients.id))
    .leftJoin(recurrenceRules, eq(sessions.recurrenceRuleId, recurrenceRules.id))
    .where(
      and(
        eq(sessions.organizationId, organizationId),
        gte(sessions.startsAt, range.from),
        lt(sessions.startsAt, range.to),
      ),
    )
    .orderBy(asc(sessions.startsAt));

  return rows.map((row) => ({
    id: row.id,
    patientId: row.patientId,
    patientName: row.patientName,
    patientSocialName: row.patientSocialName,
    patientPhoneWhatsapp: row.patientPhoneWhatsapp,
    recurrenceRuleId: row.recurrenceRuleId,
    recurrenceFrequency: row.recurrenceFrequency ?? null,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    dateKey: formatDateKeyInTz(row.startsAt, DEFAULT_TIMEZONE),
    startTime: formatTimeInTz(row.startsAt, DEFAULT_TIMEZONE),
    endTime: formatTimeInTz(row.endsAt, DEFAULT_TIMEZONE),
    durationMin: Math.max(
      15,
      Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / 60000),
    ),
    modality: row.modality,
    telehealthUrl: row.telehealthUrl,
    status: row.status,
    priceCents: row.priceCents,
    rescheduledToSessionId: row.rescheduledToSessionId,
    whatsappReminderSentAt: row.whatsappReminderSentAt?.toISOString() ?? null,
  }));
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
  db: MentalistyDb = getDb(),
): Promise<SelectablePatientOption[]> {
  return db
    .select({
      id: patients.id,
      fullName: patients.fullName,
      socialName: patients.socialName,
      phoneWhatsapp: patients.phoneWhatsapp,
      defaultModality: patients.defaultModality,
      defaultSessionPriceCents: patients.defaultSessionPriceCents,
      telehealthUrl: patients.telehealthUrl,
    })
    .from(patients)
    .where(
      and(
        eq(patients.organizationId, organizationId),
        ne(patients.status, "ARCHIVED"),
      ),
    )
    .orderBy(asc(patients.fullName));
}

export async function getAgendaDashboardSummary(
  organizationId: string,
  referenceDateKey = formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE),
  db: MentalistyDb = getDb(),
): Promise<{
  todayDateKey: string;
  todaySessions: AgendaSessionItem[];
  weekTotalCount: number;
  weekConfirmedOrCompletedCount: number;
}> {
  const weekStart = getWeekStartMonday(referenceDateKey);
  const weekEnd = addDaysToDateKey(weekStart, 6);
  const weekRange = getUtcRangeForDateKeys(weekStart, weekEnd);

  const weekSessions = await listSessionsInRange(organizationId, weekRange, db);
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
  db: MentalistyDb = getDb(),
): Promise<{
  sessionIds: string[];
  recurrenceRuleId: string | null;
  createdCount: number;
}> {
  // Verify patient belongs to the active organization and is not archived
  const [patientRow] = await db
    .select({
      id: patients.id,
      status: patients.status,
      telehealthUrl: patients.telehealthUrl,
      defaultSessionPriceCents: patients.defaultSessionPriceCents,
    })
    .from(patients)
    .where(
      and(
        eq(patients.id, input.patientId),
        eq(patients.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!patientRow) {
    throw new InvalidSessionOperationError(
      "Paciente não encontrado neste consultório.",
    );
  }
  if (patientRow.status === "ARCHIVED") {
    throw new InvalidSessionOperationError(
      "Não é possível agendar sessão para um paciente arquivado. Reative a ficha primeiro.",
    );
  }

  const [orgSettingsRow] = await db
    .select({
      defaultTelehealthUrl: organizationSettings.defaultTelehealthUrl,
    })
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, ctx.organizationId))
    .limit(1);

  const resolvedTelehealthUrl =
    input.modality === "ONLINE"
      ? input.telehealthUrl?.trim() ||
        patientRow.telehealthUrl ||
        orgSettingsRow?.defaultTelehealthUrl ||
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
    db,
  );

  const now = new Date();
  let recurrenceRuleId: string | null = null;

  if (input.recurrence !== "NONE" && slots.length > 1) {
    recurrenceRuleId = crypto.randomUUID();
    await db.insert(recurrenceRules).values({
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
      createdAt: now,
      updatedAt: now,
    });
  }

  const sessionIds: string[] = [];
  const rowsToInsert = slots.map((slot) => {
    const id = crypto.randomUUID();
    sessionIds.push(id);
    return {
      id,
      organizationId: ctx.organizationId,
      patientId: input.patientId,
      psychologistId: ctx.userId,
      recurrenceRuleId,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      modality: input.modality,
      telehealthUrl: resolvedTelehealthUrl,
      status: "SCHEDULED" as const,
      priceCents,
      createdAt: now,
      updatedAt: now,
    };
  });

  await db.insert(sessions).values(rowsToInsert);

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
    db,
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
  db: MentalistyDb = getDb(),
): Promise<{ updatedCount: number }> {
  assertValidUuid(sessionId);

  const [target] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!target) {
    throw new SessionNotFoundError();
  }

  const newStartsAt = parseLocalDateTimeToUtc(input.date, input.startTime);
  const newEndsAt = new Date(newStartsAt.getTime() + input.durationMin * 60_000);
  const priceCents = parseBrlToCents(input.priceBrl);
  const telehealthUrl =
    input.modality === "ONLINE" ? input.telehealthUrl?.trim() || null : null;
  const now = new Date();

  if (input.scope === "SINGLE" || !target.recurrenceRuleId) {
    await assertNoScheduleConflicts(
      {
        organizationId: ctx.organizationId,
        psychologistId: target.psychologistId,
        slots: [{ startsAt: newStartsAt, endsAt: newEndsAt }],
        excludeSessionIds: [target.id],
      },
      db,
    );

    await db
      .update(sessions)
      .set({
        startsAt: newStartsAt,
        endsAt: newEndsAt,
        modality: input.modality,
        telehealthUrl,
        priceCents,
        updatedAt: now,
      })
      .where(
        and(
          eq(sessions.id, target.id),
          eq(sessions.organizationId, ctx.organizationId),
        ),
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
      db,
    );

    return { updatedCount: 1 };
  }

  // THIS_AND_FOLLOWING: shift this and all subsequent SCHEDULED/CONFIRMED sessions in the same series
  const following = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.organizationId, ctx.organizationId),
        eq(sessions.recurrenceRuleId, target.recurrenceRuleId),
        gte(sessions.startsAt, target.startsAt),
        inArray(sessions.status, ["SCHEDULED", "CONFIRMED"]),
      ),
    )
    .orderBy(asc(sessions.startsAt));

  const deltaMs = newStartsAt.getTime() - target.startsAt.getTime();
  const planned = following.map((row) => {
    const shiftedStart = new Date(row.startsAt.getTime() + deltaMs);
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
    db,
  );

  for (const item of planned) {
    await db
      .update(sessions)
      .set({
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        modality: input.modality,
        telehealthUrl,
        priceCents,
        updatedAt: now,
      })
      .where(
        and(
          eq(sessions.id, item.id),
          eq(sessions.organizationId, ctx.organizationId),
        ),
      );
  }

  await db
    .update(recurrenceRules)
    .set({
      dayOfWeek: getDayOfWeekFromDateKey(input.date),
      startTimeLocal: `${input.startTime}:00`,
      durationMin: input.durationMin,
      updatedAt: now,
    })
    .where(
      and(
        eq(recurrenceRules.id, target.recurrenceRuleId),
        eq(recurrenceRules.organizationId, ctx.organizationId),
      ),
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
    db,
  );

  return { updatedCount: planned.length };
}

export async function changeSessionStatus(
  ctx: SchedulingActorContext,
  sessionId: string,
  nextStatus: SessionStatus,
  db: MentalistyDb = getDb(),
): Promise<void> {
  assertValidUuid(sessionId);

  const [existing] = await db
    .select({ id: sessions.id, status: sessions.status })
    .from(sessions)
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new SessionNotFoundError();
  }

  await db
    .update(sessions)
    .set({
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.organizationId, ctx.organizationId),
      ),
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
    db,
  );
}

/**
 * Reschedules a session preserving full clinical history: marks original as RESCHEDULED,
 * creates a new SCHEDULED session at the requested slot, and links `rescheduledToSessionId`.
 */
export async function rescheduleSession(
  ctx: SchedulingActorContext,
  sessionId: string,
  input: RescheduleSessionInput,
  db: MentalistyDb = getDb(),
): Promise<{ newSessionId: string }> {
  assertValidUuid(sessionId);

  const [original] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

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
    Math.round(
      (original.endsAt.getTime() - original.startsAt.getTime()) / 60_000,
    ),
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
    db,
  );

  const now = new Date();
  const newSessionId = crypto.randomUUID();

  await db.insert(sessions).values({
    id: newSessionId,
    organizationId: original.organizationId,
    patientId: original.patientId,
    psychologistId: original.psychologistId,
    recurrenceRuleId: original.recurrenceRuleId,
    billingPackageId: original.billingPackageId,
    startsAt: newStartsAt,
    endsAt: newEndsAt,
    modality,
    telehealthUrl,
    status: "SCHEDULED",
    priceCents: original.priceCents,
    createdAt: now,
    updatedAt: now,
  });

  await db
    .update(sessions)
    .set({
      status: "RESCHEDULED",
      rescheduledToSessionId: newSessionId,
      updatedAt: now,
    })
    .where(
      and(
        eq(sessions.id, original.id),
        eq(sessions.organizationId, ctx.organizationId),
      ),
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
    db,
  );

  return { newSessionId };
}

export async function cancelSession(
  ctx: SchedulingActorContext,
  sessionId: string,
  scope: "SINGLE" | "THIS_AND_FOLLOWING",
  db: MentalistyDb = getDb(),
): Promise<{ canceledCount: number }> {
  assertValidUuid(sessionId);

  const [target] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!target) {
    throw new SessionNotFoundError();
  }

  const now = new Date();

  if (scope === "SINGLE" || !target.recurrenceRuleId) {
    await db
      .update(sessions)
      .set({ status: "CANCELED", updatedAt: now })
      .where(
        and(
          eq(sessions.id, target.id),
          eq(sessions.organizationId, ctx.organizationId),
        ),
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
      db,
    );

    return { canceledCount: 1 };
  }

  const canceledRows = await db
    .update(sessions)
    .set({ status: "CANCELED", updatedAt: now })
    .where(
      and(
        eq(sessions.organizationId, ctx.organizationId),
        eq(sessions.recurrenceRuleId, target.recurrenceRuleId),
        gte(sessions.startsAt, target.startsAt),
        inArray(sessions.status, ["SCHEDULED", "CONFIRMED"]),
      ),
    )
    .returning();

  await db
    .update(recurrenceRules)
    .set({ isActive: false, updatedAt: now })
    .where(
      and(
        eq(recurrenceRules.id, target.recurrenceRuleId),
        eq(recurrenceRules.organizationId, ctx.organizationId),
      ),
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
        canceledCount: canceledRows.length,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
    db,
  );

  return { canceledCount: canceledRows.length };
}

export async function markWhatsAppReminderSent(
  ctx: SchedulingActorContext,
  sessionId: string,
  db: MentalistyDb = getDb(),
): Promise<{ sentAt: Date }> {
  assertValidUuid(sessionId);

  const [existing] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.organizationId, ctx.organizationId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new SessionNotFoundError();
  }

  const sentAt = new Date();
  await db
    .update(sessions)
    .set({ whatsappReminderSentAt: sentAt, updatedAt: sentAt })
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.organizationId, ctx.organizationId),
      ),
    );

  return { sentAt };
}

import { z } from "zod";
import type {
  ScheduleBlockDoc,
  ScheduleBlockType,
} from "@/lib/firebase/types";
import {
  addDaysToDateKey,
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
  getDayOfWeekFromDateKey,
  parseLocalDateTimeToUtc,
  rangesOverlap,
} from "./date-utils";

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_KEY_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const SCHEDULE_BLOCK_TYPE_META: Record<
  ScheduleBlockType,
  { label: string; shortLabel: string; description: string }
> = {
  ONE_OFF: {
    label: "Bloqueio pontual",
    shortLabel: "Pontual",
    description: "Um compromisso ou intervalo indisponível em uma data específica.",
  },
  ALL_DAY_RANGE: {
    label: "Férias / Dias inteiros",
    shortLabel: "Férias / Dia inteiro",
    description: "Bloqueia um ou vários dias inteiros (férias, feriado, congresso).",
  },
  WEEKLY_RECURRING: {
    label: "Recorrente semanal",
    shortLabel: "Semanal",
    description: "Repete toda semana nos dias escolhidos (ex.: almoço, supervisão).",
  },
};

export const createScheduleBlockSchema = z
  .object({
    type: z.enum(["ONE_OFF", "ALL_DAY_RANGE", "WEEKLY_RECURRING"]),
    title: z
      .string()
      .trim()
      .min(2, "Informe um título para o bloqueio (mín. 2 caracteres).")
      .max(80, "Máximo de 80 caracteres."),
    reason: z.string().trim().max(240).optional().or(z.literal("")),
    startsOn: z
      .string()
      .regex(DATE_KEY_REGEX, "Informe uma data inicial válida."),
    endsOn: z
      .string()
      .regex(DATE_KEY_REGEX, "Informe uma data final válida.")
      .optional()
      .or(z.literal("")),
    startTimeLocal: z
      .string()
      .regex(TIME_KEY_REGEX, "Horário inicial inválido.")
      .optional()
      .or(z.literal("")),
    endTimeLocal: z
      .string()
      .regex(TIME_KEY_REGEX, "Horário final inválido.")
      .optional()
      .or(z.literal("")),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
  })
  .superRefine((val, ctx) => {
    if (val.type === "ALL_DAY_RANGE") {
      const end = val.endsOn || val.startsOn;
      if (end < val.startsOn) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "A data final não pode ser anterior à data inicial.",
          path: ["endsOn"],
        });
      }
      return;
    }

    if (!val.startTimeLocal || !val.endTimeLocal) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe o horário inicial e o horário final.",
        path: ["startTimeLocal"],
      });
      return;
    }

    if (val.endTimeLocal <= val.startTimeLocal) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "O horário final deve ser posterior ao horário inicial.",
        path: ["endTimeLocal"],
      });
    }

    if (val.type === "WEEKLY_RECURRING") {
      if (!val.daysOfWeek || val.daysOfWeek.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Selecione ao menos 1 dia da semana para o bloqueio recorrente.",
          path: ["daysOfWeek"],
        });
      }
      if (val.endsOn && val.endsOn < val.startsOn) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "A data final da recorrência não pode ser anterior ao início.",
          path: ["endsOn"],
        });
      }
    }
  });

export type CreateScheduleBlockInput = z.infer<typeof createScheduleBlockSchema>;

export interface AgendaBlockOccurrence {
  occurrenceKey: string;
  blockId: string;
  type: ScheduleBlockType;
  title: string;
  reason: string | null;
  dateKey: string;
  isAllDay: boolean;
  startTime: string;
  endTime: string;
  startsAt: Date;
  endsAt: Date;
}

/**
 * Expands active schedule blocks into concrete date occurrences within [rangeStartKey, rangeEndKey].
 */
export function expandScheduleBlocksForRange(
  blocks: ScheduleBlockDoc[],
  rangeStartKey: string,
  rangeEndKey: string,
): AgendaBlockOccurrence[] {
  if (blocks.length === 0 || rangeEndKey < rangeStartKey) return [];

  const activeBlocks = blocks.filter((b) => b.isActive !== false);
  const occurrences: AgendaBlockOccurrence[] = [];

  let cursor = rangeStartKey;
  let guard = 0;
  while (cursor <= rangeEndKey && guard < 120) {
    const dow = getDayOfWeekFromDateKey(cursor);

    for (const block of activeBlocks) {
      if (block.type === "ONE_OFF") {
        if (block.startsOn !== cursor) continue;
        const st = block.startTimeLocal ?? "00:00";
        const et = block.endTimeLocal ?? "23:59";
        const startsAt = parseLocalDateTimeToUtc(cursor, st);
        const endsAt = parseLocalDateTimeToUtc(cursor, et);
        occurrences.push({
          occurrenceKey: `${block.id}:${cursor}`,
          blockId: block.id,
          type: block.type,
          title: block.title,
          reason: block.reason,
          dateKey: cursor,
          isAllDay: false,
          startTime: st,
          endTime: et,
          startsAt,
          endsAt,
        });
      } else if (block.type === "ALL_DAY_RANGE") {
        const endKey = block.endsOn || block.startsOn;
        if (cursor < block.startsOn || cursor > endKey) continue;
        const startsAt = parseLocalDateTimeToUtc(cursor, "00:00");
        const endsAt = parseLocalDateTimeToUtc(cursor, "23:59");
        occurrences.push({
          occurrenceKey: `${block.id}:${cursor}`,
          blockId: block.id,
          type: block.type,
          title: block.title,
          reason: block.reason,
          dateKey: cursor,
          isAllDay: true,
          startTime: "00:00",
          endTime: "23:59",
          startsAt,
          endsAt,
        });
      } else if (block.type === "WEEKLY_RECURRING") {
        if (cursor < block.startsOn) continue;
        if (block.endsOn && cursor > block.endsOn) continue;
        if (!block.daysOfWeek.includes(dow)) continue;
        const st = block.startTimeLocal ?? "12:00";
        const et = block.endTimeLocal ?? "13:00";
        const startsAt = parseLocalDateTimeToUtc(cursor, st);
        const endsAt = parseLocalDateTimeToUtc(cursor, et);
        occurrences.push({
          occurrenceKey: `${block.id}:${cursor}`,
          blockId: block.id,
          type: block.type,
          title: block.title,
          reason: block.reason,
          dateKey: cursor,
          isAllDay: false,
          startTime: st,
          endTime: et,
          startsAt,
          endsAt,
        });
      }
    }

    cursor = addDaysToDateKey(cursor, 1);
    guard++;
  }

  return occurrences.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1;
    return a.startsAt.getTime() - b.startsAt.getTime();
  });
}

/**
 * Checks whether a proposed session slot [slotStart, slotEnd) overlaps any active schedule block.
 */
export function findConflictingBlockForSlot(
  blocks: ScheduleBlockDoc[],
  slotStart: Date,
  slotEnd: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): AgendaBlockOccurrence | null {
  const startDateKey = formatDateKeyInTz(slotStart, timeZone);
  const endDateKey = formatDateKeyInTz(slotEnd, timeZone);
  const expanded = expandScheduleBlocksForRange(
    blocks,
    startDateKey,
    endDateKey,
  );

  for (const occ of expanded) {
    if (rangesOverlap(slotStart, slotEnd, occ.startsAt, occ.endsAt)) {
      return occ;
    }
  }
  return null;
}

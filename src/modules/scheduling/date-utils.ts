/**
 * Timezone-safe date/time utilities for Brazilian clinical scheduling.
 * Uses America/Sao_Paulo (UTC-03:00 — Brazil abolished DST in 2019) as default,
 * ensuring deterministic day boundaries and recurrence expansion across server timezones.
 */

export const DEFAULT_TIMEZONE = "America/Sao_Paulo";
const SAO_PAULO_OFFSET_MINUTES = -180; // UTC-03:00

export function parseLocalDateTimeToUtc(
  dateStr: string,
  timeStr: string,
  offsetMinutes = SAO_PAULO_OFFSET_MINUTES,
): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hour, minute] = timeStr.split(":").map(Number);
  const utcMs =
    Date.UTC(year, month - 1, day, hour, minute, 0, 0) -
    offsetMinutes * 60 * 1000;
  return new Date(utcMs);
}

export function formatDateKeyInTz(
  date: Date,
  timeZone = DEFAULT_TIMEZONE,
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatTimeInTz(
  date: Date,
  timeZone = DEFAULT_TIMEZONE,
): string {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

export function formatDateBrInTz(
  date: Date,
  timeZone = DEFAULT_TIMEZONE,
): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function getDayOfWeekFromDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun .. 6=Sat
}

/**
 * Expands a recurrence series into YYYY-MM-DD local date keys.
 * Supports WEEKLY (+7 days) and BIWEEKLY (+14 days), bounded by occurrencesCount and/or endsOn (max 52).
 */
export function expandRecurrenceDateKeys(params: {
  startDateKey: string;
  frequency: "NONE" | "WEEKLY" | "BIWEEKLY";
  occurrencesCount?: number;
  endsOn?: string;
}): string[] {
  if (params.frequency === "NONE") {
    return [params.startDateKey];
  }

  const stepDays = params.frequency === "WEEKLY" ? 7 : 14;
  const maxItems = Math.min(params.occurrencesCount ?? 52, 52);
  const dates: string[] = [];

  for (let i = 0; i < maxItems; i++) {
    const candidate = addDaysToDateKey(params.startDateKey, i * stepDays);
    if (params.endsOn && candidate > params.endsOn) {
      break;
    }
    dates.push(candidate);
  }

  return dates;
}

export function getWeekStartMonday(dateKey: string): string {
  const dow = getDayOfWeekFromDateKey(dateKey); // 0=Sun, 1=Mon, ...
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDaysToDateKey(dateKey, diff);
}

export function getMonthCalendarGrid(dateKey: string): {
  year: number;
  monthIndex: number; // 0-11
  gridStartDateKey: string;
  gridEndDateKey: string;
  days: Array<{ dateKey: string; inCurrentMonth: boolean }>;
} {
  const [year, month] = dateKey.split("-").map(Number);
  const firstOfMonth = `${year}-${String(month).padStart(2, "0")}-01`;
  const gridStartDateKey = getWeekStartMonday(firstOfMonth);
  const days: Array<{ dateKey: string; inCurrentMonth: boolean }> = [];

  for (let i = 0; i < 42; i++) {
    const dk = addDaysToDateKey(gridStartDateKey, i);
    const inCurrentMonth = dk.startsWith(
      `${year}-${String(month).padStart(2, "0")}-`,
    );
    days.push({ dateKey: dk, inCurrentMonth });
  }

  // Trim trailing week if entirely outside current month
  const lastRow = days.slice(35);
  const finalDays = lastRow.every((d) => !d.inCurrentMonth)
    ? days.slice(0, 35)
    : days;

  return {
    year,
    monthIndex: month - 1,
    gridStartDateKey,
    gridEndDateKey: finalDays[finalDays.length - 1].dateKey,
    days: finalDays,
  };
}

export function getUtcRangeForDateKeys(
  startDateKey: string,
  endDateKey: string,
): { from: Date; to: Date } {
  const from = parseLocalDateTimeToUtc(startDateKey, "00:00");
  const nextDayKey = addDaysToDateKey(endDateKey, 1);
  const to = parseLocalDateTimeToUtc(nextDayKey, "00:00");
  return { from, to };
}

export function rangesOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart.getTime() < bEnd.getTime() && aEnd.getTime() > bStart.getTime();
}

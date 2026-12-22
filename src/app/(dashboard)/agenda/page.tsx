import { AgendaBoard, type AgendaViewMode } from "@/components/agenda/agenda-board";
import { requireSessionContext } from "@/lib/session";
import { getWorkspaceProfileData } from "@/modules/organizations/service";
import {
  addDaysToDateKey,
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
  getMonthCalendarGrid,
  getUtcRangeForDateKeys,
  getWeekStartMonday,
} from "@/modules/scheduling/date-utils";
import {
  listSelectablePatientsForAgenda,
  listSessionsInRange,
} from "@/modules/scheduling/service";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function shiftMonth(dateKey: string, deltaMonths: number): string {
  const [y, m] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function formatPeriodLabel(
  view: AgendaViewMode,
  activeDateKey: string,
  weekStart: string,
  weekEnd: string,
): string {
  const toUtcDate = (dk: string) => {
    const [y, m, d] = dk.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  };

  if (view === "day") {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "UTC",
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(toUtcDate(activeDateKey));
  }

  if (view === "month") {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "UTC",
      month: "long",
      year: "numeric",
    }).format(toUtcDate(activeDateKey));
  }

  const fmtShort = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
  });
  const year = weekEnd.slice(0, 4);
  return `${fmtShort.format(toUtcDate(weekStart))} a ${fmtShort.format(toUtcDate(weekEnd))} de ${year}`;
}

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string }>;
}) {
  const ctx = await requireSessionContext({ redirectOnUnauth: true });
  const params = await searchParams;

  const todayDateKey = formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE);
  const view: AgendaViewMode =
    params.view === "day" || params.view === "week" || params.view === "month"
      ? params.view
      : "week";
  const activeDateKey =
    params.date && DATE_REGEX.test(params.date) ? params.date : todayDateKey;

  const weekStart = getWeekStartMonday(activeDateKey);
  const weekDays = Array.from({ length: 7 }, (_, i) =>
    addDaysToDateKey(weekStart, i),
  );
  const weekEnd = weekDays[6];
  const monthGrid = getMonthCalendarGrid(activeDateKey);

  let rangeStart = weekStart;
  let rangeEnd = weekEnd;
  let prevDateKey = addDaysToDateKey(activeDateKey, -7);
  let nextDateKey = addDaysToDateKey(activeDateKey, 7);

  if (view === "day") {
    rangeStart = activeDateKey;
    rangeEnd = activeDateKey;
    prevDateKey = addDaysToDateKey(activeDateKey, -1);
    nextDateKey = addDaysToDateKey(activeDateKey, 1);
  } else if (view === "month") {
    rangeStart = monthGrid.gridStartDateKey;
    rangeEnd = monthGrid.gridEndDateKey;
    prevDateKey = shiftMonth(activeDateKey, -1);
    nextDateKey = shiftMonth(activeDateKey, 1);
  }

  const utcRange = getUtcRangeForDateKeys(rangeStart, rangeEnd);

  const [sessions, patients, workspace] = await Promise.all([
    listSessionsInRange(ctx.organizationId, utcRange),
    listSelectablePatientsForAgenda(ctx.organizationId),
    getWorkspaceProfileData({
      userId: ctx.userId,
      organizationId: ctx.organizationId,
    }),
  ]);

  return (
    <AgendaBoard
      view={view}
      activeDateKey={activeDateKey}
      todayDateKey={todayDateKey}
      periodLabel={formatPeriodLabel(view, activeDateKey, weekStart, weekEnd)}
      prevDateKey={prevDateKey}
      nextDateKey={nextDateKey}
      weekDays={weekDays}
      monthDays={monthGrid.days}
      sessions={sessions}
      patients={patients}
      defaultDurationMin={workspace.settings.defaultSessionDurationMin}
      defaultPriceCents={workspace.settings.defaultSessionPriceCents}
      defaultTelehealthUrl={workspace.settings.defaultTelehealthUrl}
      whatsappReminderTemplate={workspace.settings.whatsappReminderTemplate}
    />
  );
}

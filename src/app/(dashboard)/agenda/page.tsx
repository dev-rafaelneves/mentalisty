"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import {
  AgendaBoard,
  type AgendaViewMode,
} from "@/components/agenda/agenda-board";
import { useAuth } from "@/components/auth-provider";
import type { ScheduleBlockDoc } from "@/lib/firebase/types";
import type { AgendaBlockOccurrence } from "@/modules/scheduling/blocks";
import {
  addDaysToDateKey,
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
  getMonthCalendarGrid,
  getUtcRangeForDateKeys,
  getWeekStartMonday,
} from "@/modules/scheduling/date-utils";
import {
  type AgendaSessionItem,
  listAgendaBlocksForRange,
  listScheduleBlocks,
  listSelectablePatientsForAgenda,
  listSessionsInRange,
  type SelectablePatientOption,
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

function AgendaPageContent() {
  const { workspace } = useAuth();
  const searchParams = useSearchParams();

  const todayDateKey = useMemo(
    () => formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE),
    [],
  );

  const rawView = searchParams.get("view");
  const view: AgendaViewMode =
    rawView === "day" || rawView === "week" || rawView === "month"
      ? rawView
      : "week";

  const rawDate = searchParams.get("date");
  const activeDateKey =
    rawDate && DATE_REGEX.test(rawDate) ? rawDate : todayDateKey;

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

  const [sessions, setSessions] = useState<AgendaSessionItem[]>([]);
  const [patients, setPatients] = useState<SelectablePatientOption[]>([]);
  const [scheduleBlocks, setScheduleBlocks] = useState<ScheduleBlockDoc[]>([]);
  const [blockOccurrences, setBlockOccurrences] = useState<
    AgendaBlockOccurrence[]
  >([]);
  const [loading, setLoading] = useState(true);

  const loadAgenda = useCallback(async () => {
    if (!workspace) return;
    setLoading(true);
    const utcRange = getUtcRangeForDateKeys(rangeStart, rangeEnd);
    try {
      const [sessList, patList, rawBlocks, expandedBlocks] = await Promise.all([
        listSessionsInRange(workspace.organization.id, utcRange),
        listSelectablePatientsForAgenda(workspace.organization.id),
        listScheduleBlocks(workspace.organization.id),
        listAgendaBlocksForRange(
          workspace.organization.id,
          rangeStart,
          rangeEnd,
        ),
      ]);
      setSessions(sessList);
      setPatients(patList);
      setScheduleBlocks(rawBlocks);
      setBlockOccurrences(expandedBlocks);
    } finally {
      setLoading(false);
    }
  }, [workspace, rangeStart, rangeEnd]);

  useEffect(() => {
    loadAgenda();
  }, [loadAgenda]);

  if (!workspace) return null;

  if (loading && sessions.length === 0) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        Carregando agenda...
      </div>
    );
  }

  return (
    <AgendaBoard
      userId={workspace.user.id}
      organizationId={workspace.organization.id}
      organizationName={workspace.organization.name}
      view={view}
      activeDateKey={activeDateKey}
      todayDateKey={todayDateKey}
      periodLabel={formatPeriodLabel(view, activeDateKey, weekStart, weekEnd)}
      prevDateKey={prevDateKey}
      nextDateKey={nextDateKey}
      weekDays={weekDays}
      monthDays={monthGrid.days}
      sessions={sessions}
      scheduleBlocks={scheduleBlocks}
      blockOccurrences={blockOccurrences}
      patients={patients}
      defaultDurationMin={workspace.settings.defaultSessionDurationMin}
      defaultPriceCents={workspace.settings.defaultSessionPriceCents}
      defaultTelehealthUrl={workspace.settings.defaultTelehealthUrl}
      whatsappReminderTemplate={workspace.settings.whatsappReminderTemplate}
      onReload={loadAgenda}
    />
  );
}

export default function AgendaPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-muted-foreground">
          Carregando agenda...
        </div>
      }
    >
      <AgendaPageContent />
    </Suspense>
  );
}

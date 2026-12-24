"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  MapPin,
  Plus,
  Repeat,
  ShieldCheck,
  Video,
} from "lucide-react";
import { Badge, Button, Card, CardBody } from "@/components/ui/primitives";
import { NewSessionModal } from "@/components/agenda/new-session-modal";
import { ScheduleBlockModal } from "@/components/agenda/schedule-block-modal";
import { SessionDrawer } from "@/components/agenda/session-drawer";
import type { ScheduleBlockDoc } from "@/lib/firebase/types";
import { cn } from "@/lib/utils";
import { formatCentsToBrl } from "@/lib/validators";
import type { AgendaBlockOccurrence } from "@/modules/scheduling/blocks";
import {
  buildIcsCalendar,
  downloadIcsFile,
  type IcsPrivacyMode,
} from "@/modules/scheduling/ics";
import type {
  AgendaSessionItem,
  SelectablePatientOption,
} from "@/modules/scheduling/service";
import {
  SESSION_STATUS_META,
  type SessionStatus,
} from "@/modules/scheduling/validators";

export type AgendaViewMode = "day" | "week" | "month";

const WEEKDAY_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const STATUS_CARD_STYLES: Record<SessionStatus, string> = {
  SCHEDULED:
    "border-l-[3px] border-l-slate-400 dark:border-l-slate-500 bg-surface hover:bg-surface-muted/70",
  CONFIRMED:
    "border-l-[3px] border-l-primary bg-accent/45 hover:bg-accent/75 dark:bg-accent/55 dark:hover:bg-accent/80",
  COMPLETED:
    "border-l-[3px] border-l-emerald-600 dark:border-l-emerald-400 bg-emerald-50/75 hover:bg-emerald-50 dark:bg-emerald-950/45 dark:hover:bg-emerald-950/65",
  NO_SHOW_CHARGED:
    "border-l-[3px] border-l-terracotta bg-terracotta-soft/75 hover:bg-terracotta-soft dark:bg-terracotta-soft/85",
  NO_SHOW_WAIVED:
    "border-l-[3px] border-l-stone-400 dark:border-l-stone-500 bg-surface-muted/65 hover:bg-surface-muted",
  CANCELED:
    "border-l-[3px] border-l-danger/80 bg-red-50/45 dark:bg-red-950/30 opacity-65 line-through",
  RESCHEDULED:
    "border-l-[3px] border-l-border-strong bg-surface-muted/50 opacity-70",
};

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

function formatDayChip(dateKey: string): { dayNum: string; weekday: string } {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay(); // 0=Sun..6=Sat
  const labels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  return { dayNum: String(d).padStart(2, "0"), weekday: labels[dow] };
}

export function AgendaBoard({
  userId,
  organizationId,
  organizationName,
  view,
  activeDateKey,
  todayDateKey,
  periodLabel,
  prevDateKey,
  nextDateKey,
  weekDays,
  monthDays,
  sessions,
  scheduleBlocks = [],
  blockOccurrences = [],
  patients,
  defaultDurationMin,
  defaultPriceCents,
  defaultTelehealthUrl,
  whatsappReminderTemplate,
  onReload,
}: {
  userId: string;
  organizationId: string;
  organizationName: string;
  view: AgendaViewMode;
  activeDateKey: string;
  todayDateKey: string;
  periodLabel: string;
  prevDateKey: string;
  nextDateKey: string;
  weekDays: string[];
  monthDays: Array<{ dateKey: string; inCurrentMonth: boolean }>;
  sessions: AgendaSessionItem[];
  scheduleBlocks?: ScheduleBlockDoc[];
  blockOccurrences?: AgendaBlockOccurrence[];
  patients: SelectablePatientOption[];
  defaultDurationMin: number;
  defaultPriceCents: number;
  defaultTelehealthUrl: string | null;
  whatsappReminderTemplate: string;
  onReload: () => Promise<void>;
}) {
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newModalDate, setNewModalDate] = useState(activeDateKey);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [icsPanelOpen, setIcsPanelOpen] = useState(false);
  const [icsPrivacyMode, setIcsPrivacyMode] =
    useState<IcsPrivacyMode>("initials");

  const selectedSession =
    sessions.find((s) => s.id === selectedSessionId) ?? null;

  const sessionsByDay = new Map<string, AgendaSessionItem[]>();
  for (const s of sessions) {
    const list = sessionsByDay.get(s.dateKey) ?? [];
    list.push(s);
    sessionsByDay.set(s.dateKey, list);
  }

  const blocksByDay = new Map<string, AgendaBlockOccurrence[]>();
  for (const blk of blockOccurrences) {
    const list = blocksByDay.get(blk.dateKey) ?? [];
    list.push(blk);
    blocksByDay.set(blk.dateKey, list);
  }

  function openNewForDate(dateKey: string) {
    setNewModalDate(dateKey);
    setNewModalOpen(true);
  }

  function handleExportPeriodIcs() {
    const icsContent = buildIcsCalendar(sessions, {
      organizationName,
      calendarName: `Mentalisty — ${periodLabel}`,
      privacyMode: icsPrivacyMode,
    });
    downloadIcsFile(`mentalisty-agenda-${view}-${activeDateKey}.ics`, icsContent);
    setIcsPanelOpen(false);
  }

  const daySessions = sessionsByDay.get(activeDateKey) ?? [];
  const dayBlocks = blocksByDay.get(activeDateKey) ?? [];
  const activePeriodCount = sessions.filter(
    (s) => s.status !== "CANCELED" && s.status !== "RESCHEDULED",
  ).length;

  return (
    <div className="space-y-5">
      {/* Editorial Agenda Header */}
      <section className="rounded-3xl border border-border bg-surface bg-editorial-atmosphere p-5 sm:p-6 shadow-[var(--shadow-card)]">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-terracotta">
                Agenda Clínica
              </span>
              <Badge tone="sage">
                {activePeriodCount}{" "}
                {pluralize(activePeriodCount, "sessão ativa", "sessões ativas")}
              </Badge>
            </div>
            <h1 className="font-serif text-3xl font-semibold tracking-[-0.02em] text-foreground capitalize">
              {periodLabel}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBlockModalOpen(true)}
            >
              <CalendarOff className="h-4 w-4" />
              Bloquear horário
              {scheduleBlocks.length > 0 ? (
                <span className="font-mono text-[11px] opacity-75">
                  ({scheduleBlocks.length})
                </span>
              ) : null}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIcsPanelOpen((v) => !v)}
            >
              <CalendarPlus className="h-4 w-4" />
              Exportar .ics
            </Button>

            <Button type="button" onClick={() => openNewForDate(activeDateKey)}>
              <Plus className="h-4 w-4" />
              Nova sessão
            </Button>
          </div>
        </div>

        {/* Inline .ics Export Privacy Selector Bar */}
        {icsPanelOpen ? (
          <div className="mt-4 rounded-2xl border border-border bg-surface/95 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5 shadow-2xs">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-foreground inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Exportar período para Google Calendar / Apple Calendar (.ics)
              </p>
              <p className="text-[11px] text-muted-foreground">
                Escolha como os títulos dos eventos serão gravados no seu
                calendário externo ({activePeriodCount}{" "}
                {pluralize(activePeriodCount, "sessão ativa", "sessões ativas")}
                ).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setIcsPrivacyMode("initials")}
                  className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                    icsPrivacyMode === "initials"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Iniciais · Sigilo CFP (M.S.)
                </button>
                <button
                  type="button"
                  onClick={() => setIcsPrivacyMode("full_name")}
                  className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                    icsPrivacyMode === "full_name"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Nome completo
                </button>
              </div>

              <Button
                type="button"
                size="sm"
                disabled={activePeriodCount === 0}
                onClick={handleExportPeriodIcs}
              >
                <Download className="h-3.5 w-3.5" />
                Baixar .ics
              </Button>
            </div>
          </div>
        ) : null}

        {/* Navigation + View Switcher Bar */}
        <div className="mt-5 pt-4 border-t border-border/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <Link href={`/agenda?view=${view}&date=${prevDateKey}`}>
              <Button variant="outline" size="icon" aria-label="Período anterior">
                <ChevronLeft className="h-4 w-4" />
              </Button>
            </Link>
            <Link href={`/agenda?view=${view}&date=${todayDateKey}`}>
              <Button
                variant={activeDateKey === todayDateKey ? "secondary" : "outline"}
                size="sm"
              >
                Hoje
              </Button>
            </Link>
            <Link href={`/agenda?view=${view}&date=${nextDateKey}`}>
              <Button variant="outline" size="icon" aria-label="Próximo período">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          <div
            role="tablist"
            aria-label="Modo de visualização da agenda"
            className="inline-flex rounded-xl border border-border bg-surface-muted/75 p-1"
          >
            {(
              [
                { key: "day", label: "Dia" },
                { key: "week", label: "Semana" },
                { key: "month", label: "Mês" },
              ] as const
            ).map((item) => (
              <Link
                key={item.key}
                href={`/agenda?view=${item.key}&date=${activeDateKey}`}
                role="tab"
                aria-selected={view === item.key}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all",
                  view === item.key
                    ? "bg-surface text-foreground shadow-xs ring-1 ring-border/70"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* DAY VIEW */}
      {view === "day" ? (
        <Card>
          <CardBody className="pt-5 space-y-3">
            {dayBlocks.length > 0 ? (
              <div className="space-y-2">
                {dayBlocks.map((blk) => (
                  <button
                    key={blk.occurrenceKey}
                    type="button"
                    onClick={() => setBlockModalOpen(true)}
                    className="w-full rounded-2xl border border-dashed border-stone-400/80 dark:border-stone-600 bg-surface-muted/70 hover:bg-surface-muted px-4 py-3 text-left flex flex-wrap items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-stone-200/80 text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                        <CalendarOff className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {blk.title}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {blk.isAllDay
                            ? "Bloqueio de dia inteiro"
                            : `${blk.startTime}–${blk.endTime}`}
                          {blk.reason ? ` · ${blk.reason}` : ""}
                        </p>
                      </div>
                    </div>
                    <Badge tone="neutral">Bloqueado</Badge>
                  </button>
                ))}
              </div>
            ) : null}

            {daySessions.length === 0 && dayBlocks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-surface-muted/35 py-12 px-4 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                  <CalendarDays className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-serif text-lg font-semibold text-foreground">
                    Dia livre na agenda
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Nenhuma sessão agendada para esta data.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openNewForDate(activeDateKey)}
                >
                  <Plus className="h-4 w-4" />
                  Agendar neste dia
                </Button>
              </div>
            ) : (
              daySessions.map((session) => {
                const meta = SESSION_STATUS_META[session.status];
                const name = session.patientSocialName || session.patientName;
                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => setSelectedSessionId(session.id)}
                    className={cn(
                      "w-full rounded-2xl border border-border p-4 text-left transition-all hover:shadow-xs cursor-pointer",
                      STATUS_CARD_STYLES[session.status],
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="rounded-xl border border-border/80 bg-surface/90 px-3 py-1.5 text-center shrink-0">
                          <span className="block font-mono text-sm font-semibold text-foreground tabular-nums">
                            {session.startTime}
                          </span>
                          <span className="block font-mono text-[10px] text-muted-foreground tabular-nums">
                            {session.endTime}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground truncate">
                              {name}
                            </span>
                            {session.recurrenceFrequency ? (
                              <Repeat
                                className="h-3.5 w-3.5 text-primary shrink-0"
                                aria-label="Sessão recorrente"
                              />
                            ) : null}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              {session.modality === "ONLINE" ? (
                                <Video className="h-3.5 w-3.5 text-primary" />
                              ) : (
                                <MapPin className="h-3.5 w-3.5 text-terracotta" />
                              )}
                              {session.modality === "ONLINE"
                                ? "Online"
                                : "Presencial"}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Clock className="h-3 w-3" />
                              {session.durationMin} min
                            </span>
                            <span className="font-mono font-medium text-foreground/85 tabular-nums">
                              {formatCentsToBrl(session.priceCents)}
                            </span>
                            {session.whatsappReminderSentAt ? (
                              <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                                · Lembrete enviado
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <Badge tone={meta.tone}>{meta.shortLabel}</Badge>
                    </div>
                  </button>
                );
              })
            )}
          </CardBody>
        </Card>
      ) : null}

      {/* WEEK VIEW */}
      {view === "week" ? (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDays.map((dateKey) => {
            const chip = formatDayChip(dateKey);
            const isToday = dateKey === todayDateKey;
            const list = sessionsByDay.get(dateKey) ?? [];
            const dayBlkList = blocksByDay.get(dateKey) ?? [];

            return (
              <div
                key={dateKey}
                className={cn(
                  "rounded-2xl border bg-surface flex flex-col min-h-[250px] shadow-[var(--shadow-card)] overflow-hidden transition-colors",
                  isToday
                    ? "border-primary/60 ring-1 ring-primary/25"
                    : "border-border",
                )}
              >
                <div
                  className={cn(
                    "flex items-center justify-between border-b px-3 py-2.5",
                    isToday
                      ? "border-primary/25 bg-accent/55"
                      : "border-border/80 bg-surface-muted/35",
                  )}
                >
                  <Link
                    href={`/agenda?view=day&date=${dateKey}`}
                    className="flex items-center gap-1.5 hover:text-primary transition-colors"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {chip.weekday}
                    </span>
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums",
                        isToday
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground",
                      )}
                    >
                      {chip.dayNum}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => openNewForDate(dateKey)}
                    aria-label={`Nova sessão em ${dateKey}`}
                    title="Agendar neste dia"
                    className="rounded-lg p-1 text-muted-foreground hover:bg-surface hover:text-foreground cursor-pointer transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="p-2 space-y-2 flex-1">
                  {dayBlkList.map((blk) => (
                    <button
                      key={blk.occurrenceKey}
                      type="button"
                      onClick={() => setBlockModalOpen(true)}
                      className="w-full rounded-xl border border-dashed border-stone-400/80 dark:border-stone-600 bg-surface-muted/75 hover:bg-surface-muted p-2 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                        <CalendarOff className="h-3 w-3 shrink-0" />
                        <span>
                          {blk.isAllDay
                            ? "Dia inteiro"
                            : `${blk.startTime}–${blk.endTime}`}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-foreground/85 truncate">
                        {blk.title}
                      </p>
                    </button>
                  ))}

                  {list.length === 0 && dayBlkList.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => openNewForDate(dateKey)}
                      className="w-full h-full min-h-[150px] rounded-xl border border-dashed border-transparent hover:border-border hover:bg-surface-muted/35 flex flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground/65 hover:text-muted-foreground transition-colors cursor-pointer"
                    >
                      <span>Livre</span>
                    </button>
                  ) : (
                    list.map((session) => {
                      const name =
                        session.patientSocialName || session.patientName;
                      const meta = SESSION_STATUS_META[session.status];
                      return (
                        <button
                          key={session.id}
                          type="button"
                          onClick={() => setSelectedSessionId(session.id)}
                          className={cn(
                            "w-full rounded-xl border border-border/80 p-2.5 text-left transition-all hover:shadow-xs cursor-pointer",
                            STATUS_CARD_STYLES[session.status],
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] font-semibold text-foreground tabular-nums">
                              {session.startTime}
                            </span>
                            {session.recurrenceFrequency ? (
                              <Repeat className="h-3 w-3 text-primary shrink-0" />
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs font-semibold text-foreground truncate">
                            {name}
                          </p>
                          <p className="mt-0.5 text-[10px] text-muted-foreground truncate">
                            {meta.shortLabel} ·{" "}
                            {session.modality === "ONLINE" ? "Online" : "Pres."}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* MONTH VIEW */}
      {view === "month" ? (
        <Card>
          <CardBody className="p-3 sm:p-5">
            <div className="grid grid-cols-7 gap-1.5 mb-2">
              {WEEKDAY_SHORT.map((label) => (
                <div
                  key={label}
                  className="py-1 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  {label}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {monthDays.map(({ dateKey, inCurrentMonth }) => {
                const isToday = dateKey === todayDateKey;
                const dayNum = Number(dateKey.split("-")[2]);
                const list = sessionsByDay.get(dateKey) ?? [];
                const dayBlkList = blocksByDay.get(dateKey) ?? [];

                return (
                  <div
                    key={dateKey}
                    className={cn(
                      "group min-h-[100px] rounded-xl border p-1.5 flex flex-col gap-1 transition-colors",
                      inCurrentMonth
                        ? "bg-surface border-border"
                        : "bg-surface-muted/35 border-border/50 opacity-55",
                      isToday &&
                        "border-primary/70 bg-accent/20 ring-1 ring-primary/20",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <Link
                        href={`/agenda?view=day&date=${dateKey}`}
                        className={cn(
                          "inline-flex h-5.5 w-5.5 items-center justify-center rounded-full font-mono text-[11px] font-semibold tabular-nums",
                          isToday
                            ? "bg-primary text-primary-foreground"
                            : "text-foreground hover:bg-surface-muted",
                        )}
                      >
                        {dayNum}
                      </Link>
                      <div className="flex items-center gap-1">
                        {list.length > 0 ? (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {list.length}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openNewForDate(dateKey)}
                          aria-label={`Nova sessão em ${dateKey}`}
                          className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-opacity cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      {dayBlkList.slice(0, 1).map((blk) => (
                        <button
                          key={blk.occurrenceKey}
                          type="button"
                          onClick={() => setBlockModalOpen(true)}
                          className="w-full truncate rounded-md border border-dashed border-stone-400/80 dark:border-stone-600 bg-surface-muted/80 px-1.5 py-0.5 text-left text-[10px] font-medium text-muted-foreground cursor-pointer"
                        >
                          {blk.isAllDay ? "Bloq." : blk.startTime} {blk.title}
                        </button>
                      ))}
                      {list.slice(0, 3).map((session) => (
                        <button
                          key={session.id}
                          type="button"
                          onClick={() => setSelectedSessionId(session.id)}
                          className={cn(
                            "w-full truncate rounded-md px-1.5 py-0.5 text-left text-[10px] font-medium text-foreground cursor-pointer transition-colors",
                            STATUS_CARD_STYLES[session.status],
                          )}
                        >
                          <span className="font-mono tabular-nums">
                            {session.startTime}
                          </span>{" "}
                          {
                            (
                              session.patientSocialName || session.patientName
                            ).split(" ")[0]
                          }
                        </button>
                      ))}
                      {list.length > 3 ? (
                        <Link
                          href={`/agenda?view=day&date=${dateKey}`}
                          className="block text-[10px] font-semibold text-primary hover:underline px-1"
                        >
                          +{list.length - 3} mais
                        </Link>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border/70 bg-surface/65 px-4 py-2.5 text-[11px] text-muted-foreground">
        <span className="font-semibold text-foreground">Status:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
          Agendada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" />
          Confirmada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
          Realizada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-terracotta" />
          Falta cobrada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-stone-400" />
          Falta isenta
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-stone-500 bg-surface-muted" />
          Horário bloqueado
        </span>
      </div>

      {/* Modals & Drawers */}
      <ScheduleBlockModal
        key={blockModalOpen ? "blk-open" : "blk-closed"}
        open={blockModalOpen}
        userId={userId}
        organizationId={organizationId}
        defaultDateKey={activeDateKey}
        existingBlocks={scheduleBlocks}
        onClose={() => setBlockModalOpen(false)}
        onChanged={onReload}
      />

      <NewSessionModal
        key={`${newModalDate}-${newModalOpen ? "open" : "closed"}`}
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onCreated={onReload}
        userId={userId}
        organizationId={organizationId}
        initialDate={newModalDate}
        patients={patients}
        defaultDurationMin={defaultDurationMin}
        defaultPriceCents={defaultPriceCents}
        defaultTelehealthUrl={defaultTelehealthUrl}
      />

      <SessionDrawer
        key={selectedSession?.id ?? "none"}
        userId={userId}
        organizationId={organizationId}
        organizationName={organizationName}
        session={selectedSession}
        whatsappReminderTemplate={whatsappReminderTemplate}
        onClose={() => setSelectedSessionId(null)}
        onMutated={onReload}
      />

      {/* Mobile 1-Thumb Floating Action Button for Quick Scheduling */}
      <button
        type="button"
        onClick={() => {
          setNewModalDate(activeDateKey);
          setNewModalOpen(true);
        }}
        aria-label="Agendar nova sessão"
        className="lg:hidden fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 inline-flex h-13 items-center gap-2 rounded-full bg-primary px-4.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 ring-1 ring-white/15 active:scale-95 transition-transform cursor-pointer"
      >
        <Plus className="h-5 w-5" />
        <span>Nova sessão</span>
      </button>
    </div>
  );
}

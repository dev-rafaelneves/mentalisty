"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Plus,
  Repeat,
  Video,
} from "lucide-react";
import { Badge, Button, Card, CardBody } from "@/components/ui/primitives";
import { NewSessionModal } from "@/components/agenda/new-session-modal";
import { SessionDrawer } from "@/components/agenda/session-drawer";
import { cn } from "@/lib/utils";
import { formatCentsToBrl } from "@/lib/validators";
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
  SCHEDULED: "border-l-4 border-l-slate-400 bg-surface hover:bg-surface-muted/60",
  CONFIRMED: "border-l-4 border-l-primary bg-accent/40 hover:bg-accent/70",
  COMPLETED: "border-l-4 border-l-emerald-600 bg-emerald-50/70 hover:bg-emerald-50",
  NO_SHOW_CHARGED: "border-l-4 border-l-amber-600 bg-amber-50/70 hover:bg-amber-50",
  NO_SHOW_WAIVED: "border-l-4 border-l-stone-400 bg-stone-50 hover:bg-stone-100/70",
  CANCELED: "border-l-4 border-l-red-400 bg-red-50/40 opacity-65 line-through",
  RESCHEDULED: "border-l-4 border-l-slate-300 bg-surface-muted/50 opacity-65",
};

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
  view,
  activeDateKey,
  todayDateKey,
  periodLabel,
  prevDateKey,
  nextDateKey,
  weekDays,
  monthDays,
  sessions,
  patients,
  defaultDurationMin,
  defaultPriceCents,
  defaultTelehealthUrl,
  whatsappReminderTemplate,
  onReload,
}: {
  userId: string;
  organizationId: string;
  view: AgendaViewMode;
  activeDateKey: string;
  todayDateKey: string;
  periodLabel: string;
  prevDateKey: string;
  nextDateKey: string;
  weekDays: string[];
  monthDays: Array<{ dateKey: string; inCurrentMonth: boolean }>;
  sessions: AgendaSessionItem[];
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

  const selectedSession =
    sessions.find((s) => s.id === selectedSessionId) ?? null;

  const sessionsByDay = new Map<string, AgendaSessionItem[]>();
  for (const s of sessions) {
    const list = sessionsByDay.get(s.dateKey) ?? [];
    list.push(s);
    sessionsByDay.set(s.dateKey, list);
  }

  function openNewForDate(dateKey: string) {
    setNewModalDate(dateKey);
    setNewModalOpen(true);
  }

  const daySessions = sessionsByDay.get(activeDateKey) ?? [];

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-foreground">
            Agenda
          </h1>
          <p className="mt-1 text-sm text-muted-foreground capitalize">
            {periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => openNewForDate(activeDateKey)}>
            <Plus className="h-4 w-4" />
            Nova sessão
          </Button>
        </div>
      </div>

      {/* Navigation + View Switcher */}
      <Card>
        <CardBody className="py-3.5 px-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <Link href={`/agenda?view=${view}&date=${prevDateKey}`}>
              <Button variant="outline" size="icon" aria-label="Período anterior">
                <ChevronLeft className="h-4 w-4" />
              </Button>
            </Link>
            <Link href={`/agenda?view=${view}&date=${todayDateKey}`}>
              <Button variant="outline" size="sm">
                Hoje
              </Button>
            </Link>
            <Link href={`/agenda?view=${view}&date=${nextDateKey}`}>
              <Button variant="outline" size="icon" aria-label="Próximo período">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          <div className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-1">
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
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
                  view === item.key
                    ? "bg-surface text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* DAY VIEW */}
      {view === "day" ? (
        <Card>
          <CardBody className="pt-5 space-y-3">
            {daySessions.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                  <CalendarDays className="h-6 w-6" />
                </div>
                <p className="font-serif text-lg font-semibold text-foreground">
                  Nenhuma sessão agendada para este dia
                </p>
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
                      "w-full rounded-xl border border-border p-4 text-left transition-colors cursor-pointer",
                      STATUS_CARD_STYLES[session.status],
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-sm font-semibold text-foreground shrink-0">
                          {session.startTime}–{session.endTime}
                        </span>
                        <span className="font-medium text-foreground truncate">
                          {name}
                        </span>
                        {session.recurrenceFrequency ? (
                          <Repeat
                            className="h-3.5 w-3.5 text-primary shrink-0"
                            aria-label="Sessão recorrente"
                          />
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={meta.tone}>{meta.shortLabel}</Badge>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        {session.modality === "ONLINE" ? (
                          <Video className="h-3.5 w-3.5" />
                        ) : (
                          <MapPin className="h-3.5 w-3.5" />
                        )}
                        {session.modality === "ONLINE" ? "Online" : "Presencial"}
                      </span>
                      <span>{formatCentsToBrl(session.priceCents)}</span>
                      {session.whatsappReminderSentAt ? (
                        <span className="text-emerald-700 font-medium">
                          · Lembrete enviado
                        </span>
                      ) : null}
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

            return (
              <div
                key={dateKey}
                className={cn(
                  "rounded-2xl border bg-surface flex flex-col min-h-[220px]",
                  isToday ? "border-primary ring-1 ring-primary/20" : "border-border",
                )}
              >
                <div className="flex items-center justify-between border-b border-border/80 px-3 py-2.5">
                  <Link
                    href={`/agenda?view=day&date=${dateKey}`}
                    className="flex items-baseline gap-1.5 hover:text-primary"
                  >
                    <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                      {chip.weekday}
                    </span>
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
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
                    className="rounded-md p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="p-2 space-y-1.5 flex-1">
                  {list.length === 0 ? (
                    <p className="py-6 text-center text-[11px] text-muted-foreground/70">
                      Livre
                    </p>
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
                            "w-full rounded-lg border border-border/80 p-2 text-left transition-colors cursor-pointer",
                            STATUS_CARD_STYLES[session.status],
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] font-semibold text-foreground">
                              {session.startTime}
                            </span>
                            {session.recurrenceFrequency ? (
                              <Repeat className="h-3 w-3 text-primary shrink-0" />
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-foreground truncate">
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
          <CardBody className="p-3 sm:p-4">
            <div className="grid grid-cols-7 gap-1 mb-2">
              {WEEKDAY_SHORT.map((label) => (
                <div
                  key={label}
                  className="py-1 text-center text-[11px] font-semibold uppercase text-muted-foreground"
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

                return (
                  <div
                    key={dateKey}
                    className={cn(
                      "min-h-[92px] rounded-xl border p-1.5 flex flex-col gap-1",
                      inCurrentMonth
                        ? "bg-surface border-border"
                        : "bg-surface-muted/40 border-border/50 opacity-60",
                      isToday && "border-primary ring-1 ring-primary/20",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <Link
                        href={`/agenda?view=day&date=${dateKey}`}
                        className={cn(
                          "inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold",
                          isToday
                            ? "bg-primary text-primary-foreground"
                            : "text-foreground hover:bg-surface-muted",
                        )}
                      >
                        {dayNum}
                      </Link>
                      {list.length > 0 ? (
                        <span className="text-[10px] text-muted-foreground">
                          {list.length}
                        </span>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      {list.slice(0, 3).map((session) => (
                        <button
                          key={session.id}
                          type="button"
                          onClick={() => setSelectedSessionId(session.id)}
                          className={cn(
                            "w-full truncate rounded px-1.5 py-0.5 text-left text-[10px] font-medium cursor-pointer",
                            STATUS_CARD_STYLES[session.status],
                          )}
                        >
                          {session.startTime}{" "}
                          {(session.patientSocialName || session.patientName).split(
                            " ",
                          )[0]}
                        </button>
                      ))}
                      {list.length > 3 ? (
                        <Link
                          href={`/agenda?view=day&date=${dateKey}`}
                          className="block text-[10px] font-medium text-primary hover:underline px-1"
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
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground">Legenda:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
          Agendada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" />
          Confirmada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          Realizada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
          Falta cobrada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-stone-400" />
          Falta não cobrada
        </span>
      </div>

      {/* Modals & Drawers */}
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
        session={selectedSession}
        whatsappReminderTemplate={whatsappReminderTemplate}
        onClose={() => setSelectedSessionId(null)}
        onMutated={onReload}
      />
    </div>
  );
}

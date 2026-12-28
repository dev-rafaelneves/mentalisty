"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Ban,
  CalendarOff,
  CheckCircle2,
  Clock,
  Loader2,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";
import { useDialogAccessibility } from "@/components/ui/use-dialog-a11y";
import type {
  ScheduleBlockDoc,
  ScheduleBlockType,
} from "@/lib/firebase/types";
import {
  createScheduleBlockSchema,
  SCHEDULE_BLOCK_TYPE_META,
} from "@/modules/scheduling/blocks";
import {
  createScheduleBlock,
  deleteScheduleBlock,
  type AffectedSessionWarning,
} from "@/modules/scheduling/service";

const WEEKDAY_CHIPS = [
  { dow: 1, label: "Seg" },
  { dow: 2, label: "Ter" },
  { dow: 3, label: "Qua" },
  { dow: 4, label: "Qui" },
  { dow: 5, label: "Sex" },
  { dow: 6, label: "Sáb" },
  { dow: 0, label: "Dom" },
] as const;

function formatDateBr(dateKey: string): string {
  const [y, m, d] = dateKey.split("-");
  return `${d}/${m}/${y}`;
}

export function ScheduleBlockModal({
  open,
  userId,
  organizationId,
  defaultDateKey,
  existingBlocks,
  onClose,
  onChanged,
}: {
  open: boolean;
  userId: string;
  organizationId: string;
  defaultDateKey: string;
  existingBlocks: ScheduleBlockDoc[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [type, setType] = useState<ScheduleBlockType>("ONE_OFF");
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");
  const [startsOn, setStartsOn] = useState(defaultDateKey);
  const [endsOn, setEndsOn] = useState(defaultDateKey);
  const [startTimeLocal, setStartTimeLocal] = useState("12:00");
  const [endTimeLocal, setEndTimeLocal] = useState("13:00");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 2, 3, 4, 5]);

  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [affectedWarning, setAffectedWarning] = useState<
    AffectedSessionWarning[]
  >([]);
  const dialogRef = useDialogAccessibility({ open, onClose });

  if (!open) return null;

  function applyQuickPreset(preset: "lunch" | "supervision" | "vacation") {
    setError(null);
    setNotice(null);
    setAffectedWarning([]);
    if (preset === "lunch") {
      setType("WEEKLY_RECURRING");
      setTitle("Horário de Almoço");
      setStartTimeLocal("12:00");
      setEndTimeLocal("13:00");
      setDaysOfWeek([1, 2, 3, 4, 5]);
      setEndsOn("");
    } else if (preset === "supervision") {
      setType("WEEKLY_RECURRING");
      setTitle("Supervisão Clínica");
      setStartTimeLocal("18:00");
      setEndTimeLocal("19:00");
      setDaysOfWeek([4]);
      setEndsOn("");
    } else {
      setType("ALL_DAY_RANGE");
      setTitle("Férias / Recesso");
      setStartsOn(defaultDateKey);
      setEndsOn(defaultDateKey);
    }
  }

  function toggleWeekday(dow: number) {
    setDaysOfWeek((prev) =>
      prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setAffectedWarning([]);

    const parsed = createScheduleBlockSchema.safeParse({
      type,
      title,
      reason,
      startsOn,
      endsOn: type === "ONE_OFF" ? "" : endsOn,
      startTimeLocal: type === "ALL_DAY_RANGE" ? "" : startTimeLocal,
      endTimeLocal: type === "ALL_DAY_RANGE" ? "" : endTimeLocal,
      daysOfWeek: type === "WEEKLY_RECURRING" ? daysOfWeek : [],
    });

    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          "Verifique os dados do bloqueio antes de salvar.",
      );
      return;
    }

    setBusy(true);
    try {
      const result = await createScheduleBlock(
        { userId, organizationId },
        parsed.data,
      );
      setTitle("");
      setReason("");
      setAffectedWarning(result.affectedSessions);
      setNotice("Bloqueio de horário salvo na Agenda.");
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o bloqueio.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(blockId: string) {
    setError(null);
    setNotice(null);
    setDeletingId(blockId);
    try {
      await deleteScheduleBlock({ userId, organizationId }, blockId);
      setNotice("Bloqueio removido da Agenda.");
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao remover bloqueio.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-block-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="my-auto w-full max-w-xl rounded-3xl border border-border bg-surface shadow-[var(--shadow-elevated)] overflow-hidden focus:outline-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border bg-editorial-atmosphere px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <CalendarOff className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-terracotta">
                Disponibilidade da Agenda
              </p>
              <h2
                id="schedule-block-title"
                className="font-serif text-xl font-semibold text-foreground"
              >
                Bloqueios de Horário
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[80dvh] overflow-y-auto p-6 space-y-6">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-muted-foreground mr-1">
              Atalhos:
            </span>
            <button
              type="button"
              onClick={() => applyQuickPreset("lunch")}
              className="rounded-full border border-border bg-surface-muted/50 px-3 py-1 text-xs font-medium text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
            >
              Almoço (Seg–Sex 12h–13h)
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset("supervision")}
              className="rounded-full border border-border bg-surface-muted/50 px-3 py-1 text-xs font-medium text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
            >
              Supervisão semanal
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset("vacation")}
              className="rounded-full border border-border bg-surface-muted/50 px-3 py-1 text-xs font-medium text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
            >
              Férias / Recesso
            </button>
          </div>

          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
          {notice ? (
            <AlertBanner tone="success">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                {notice}
              </span>
            </AlertBanner>
          ) : null}

          {affectedWarning.length > 0 ? (
            <AlertBanner
              tone="warning"
              title={`Atenção: ${affectedWarning.length} ${affectedWarning.length === 1 ? "sessão já estava agendada" : "sessões já estavam agendadas"} neste período`}
            >
              <div className="space-y-1.5 mt-1 text-xs">
                <p className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Nenhuma sessão foi cancelada automaticamente. Remarque ou
                  cancele manualmente se necessário:
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {affectedWarning.slice(0, 6).map((s) => (
                    <li key={s.id}>
                      <span className="font-mono">{s.dateBr}</span> às{" "}
                      <span className="font-mono">{s.startTime}</span> —{" "}
                      <strong>{s.patientName}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            </AlertBanner>
          ) : null}

          {/* Create Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-surface-muted/55 p-1">
              {(["ONE_OFF", "ALL_DAY_RANGE", "WEEKLY_RECURRING"] as const).map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setType(t);
                      if (t === "WEEKLY_RECURRING") setEndsOn("");
                      if (t === "ALL_DAY_RANGE" && !endsOn) setEndsOn(startsOn);
                    }}
                    className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      type === t
                        ? "bg-primary text-primary-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {SCHEDULE_BLOCK_TYPE_META[t].shortLabel}
                  </button>
                ),
              )}
            </div>

            <div>
              <FieldLabel htmlFor="blk_title">Título do bloqueio *</FieldLabel>
              <Input
                id="blk_title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Horário de Almoço, Férias, Consulta médica"
              />
            </div>

            {type === "ALL_DAY_RANGE" ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="blk_start_d">Data inicial *</FieldLabel>
                  <Input
                    id="blk_start_d"
                    type="date"
                    required
                    value={startsOn}
                    onChange={(e) => {
                      setStartsOn(e.target.value);
                      if (!endsOn || endsOn < e.target.value) {
                        setEndsOn(e.target.value);
                      }
                    }}
                    className="font-mono"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="blk_end_d">Data final *</FieldLabel>
                  <Input
                    id="blk_end_d"
                    type="date"
                    required
                    value={endsOn || startsOn}
                    min={startsOn}
                    onChange={(e) => setEndsOn(e.target.value)}
                    className="font-mono"
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <FieldLabel htmlFor="blk_date">
                      {type === "WEEKLY_RECURRING" ? "A partir de *" : "Data *"}
                    </FieldLabel>
                    <Input
                      id="blk_date"
                      type="date"
                      required
                      value={startsOn}
                      onChange={(e) => setStartsOn(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="blk_st">Início *</FieldLabel>
                    <Input
                      id="blk_st"
                      type="time"
                      required
                      value={startTimeLocal}
                      onChange={(e) => setStartTimeLocal(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="blk_et">Fim *</FieldLabel>
                    <Input
                      id="blk_et"
                      type="time"
                      required
                      value={endTimeLocal}
                      onChange={(e) => setEndTimeLocal(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                </div>

                {type === "WEEKLY_RECURRING" ? (
                  <div className="space-y-3">
                    <div>
                      <FieldLabel>Dias da semana *</FieldLabel>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAY_CHIPS.map((w) => {
                          const active = daysOfWeek.includes(w.dow);
                          return (
                            <button
                              key={w.dow}
                              type="button"
                              onClick={() => toggleWeekday(w.dow)}
                              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                active
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-surface text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {w.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <FieldLabel htmlFor="blk_rec_end">
                        Encerrar recorrência em (opcional)
                      </FieldLabel>
                      <Input
                        id="blk_rec_end"
                        type="date"
                        value={endsOn}
                        min={startsOn}
                        onChange={(e) => setEndsOn(e.target.value)}
                        className="font-mono max-w-[200px]"
                      />
                    </div>
                  </div>
                ) : null}
              </>
            )}

            <div>
              <FieldLabel htmlFor="blk_reason">
                Observação interna (opcional)
              </FieldLabel>
              <Input
                id="blk_reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex.: Congresso de Psicologia Clínica"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border/70">
              <Button type="button" variant="ghost" onClick={onClose}>
                Fechar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Ban className="h-4 w-4" />
                )}
                Salvar bloqueio
              </Button>
            </div>
          </form>

          {/* Active Blocks List */}
          <div className="space-y-2.5 pt-2 border-t border-border">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Bloqueios ativos ({existingBlocks.length})
            </p>
            {existingBlocks.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nenhum bloqueio cadastrado no consultório.
              </p>
            ) : (
              <div className="space-y-2">
                {existingBlocks.map((blk) => (
                  <div
                    key={blk.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface-muted/40 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {blk.title}
                        </p>
                        <Badge tone="neutral">
                          {blk.type === "WEEKLY_RECURRING" ? (
                            <Repeat className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {SCHEDULE_BLOCK_TYPE_META[blk.type].shortLabel}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground font-mono mt-0.5">
                        {blk.type === "ALL_DAY_RANGE"
                          ? `${formatDateBr(blk.startsOn)}${blk.endsOn && blk.endsOn !== blk.startsOn ? ` a ${formatDateBr(blk.endsOn)}` : ""} · Dia inteiro`
                          : blk.type === "WEEKLY_RECURRING"
                            ? `${blk.daysOfWeek
                                .map(
                                  (d) =>
                                    WEEKDAY_CHIPS.find((w) => w.dow === d)
                                      ?.label ?? "",
                                )
                                .join(", ")} · ${blk.startTimeLocal}–${blk.endTimeLocal}`
                            : `${formatDateBr(blk.startsOn)} · ${blk.startTimeLocal}–${blk.endTimeLocal}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === blk.id}
                      onClick={() => void handleDelete(blk.id)}
                      aria-label={`Remover bloqueio ${blk.title}`}
                      className="rounded-xl p-2 text-muted-foreground hover:bg-red-50 hover:text-danger dark:hover:bg-red-950/40 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {deletingId === blk.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

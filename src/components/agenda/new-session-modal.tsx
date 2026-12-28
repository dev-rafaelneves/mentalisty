"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarPlus, Loader2, MapPin, Repeat, Video, X } from "lucide-react";
import {
  AlertBanner,
  Button,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";
import { useDialogAccessibility } from "@/components/ui/use-dialog-a11y";
import {
  createSessionOrSeries,
  type SelectablePatientOption,
} from "@/modules/scheduling/service";
import { createSessionSchema } from "@/modules/scheduling/validators";

export function NewSessionModal({
  open,
  onClose,
  onCreated,
  userId,
  organizationId,
  initialDate,
  patients,
  defaultDurationMin,
  defaultPriceCents,
  defaultTelehealthUrl,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => Promise<void>;
  userId: string;
  organizationId: string;
  initialDate: string;
  patients: SelectablePatientOption[];
  defaultDurationMin: number;
  defaultPriceCents: number;
  defaultTelehealthUrl: string | null;
}) {
  const formatCents = (cents: number) =>
    (cents / 100).toFixed(2).replace(".", ",");

  const firstPatient = patients[0] ?? null;

  const [patientId, setPatientId] = useState(firstPatient?.id ?? "");
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState("09:00");
  const [durationMin, setDurationMin] = useState(String(defaultDurationMin));
  const [modality, setModality] = useState<"ONLINE" | "IN_PERSON">(
    firstPatient?.defaultModality ?? "ONLINE",
  );
  const [telehealthUrl, setTelehealthUrl] = useState(
    firstPatient?.telehealthUrl ?? defaultTelehealthUrl ?? "",
  );
  const [priceBrl, setPriceBrl] = useState(
    formatCents(firstPatient?.defaultSessionPriceCents ?? defaultPriceCents),
  );
  const [recurrence, setRecurrence] = useState<"NONE" | "WEEKLY" | "BIWEEKLY">(
    "NONE",
  );
  const [endMode, setEndMode] = useState<"COUNT" | "DATE">("COUNT");
  const [occurrencesCount, setOccurrencesCount] = useState("8");
  const [endsOn, setEndsOn] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useDialogAccessibility({ open, onClose });

  if (!open) return null;

  function handlePatientSelect(nextId: string) {
    setPatientId(nextId);
    const chosen = patients.find((p) => p.id === nextId);
    if (!chosen) return;
    setModality(chosen.defaultModality);
    setTelehealthUrl(chosen.telehealthUrl ?? defaultTelehealthUrl ?? "");
    setPriceBrl(
      formatCents(chosen.defaultSessionPriceCents ?? defaultPriceCents),
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = createSessionSchema.safeParse({
      patientId,
      date,
      startTime,
      durationMin: Number(durationMin),
      modality,
      telehealthUrl,
      priceBrl,
      recurrence,
      occurrencesCount:
        recurrence !== "NONE" && endMode === "COUNT"
          ? Number(occurrencesCount)
          : undefined,
      endsOn: recurrence !== "NONE" && endMode === "DATE" ? endsOn : undefined,
    });

    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors)[0]?.[0];
      setError(firstErr || "Verifique os campos do agendamento.");
      return;
    }

    setSubmitting(true);
    try {
      await createSessionOrSeries({ userId, organizationId }, parsed.data);
      await onCreated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar o agendamento.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-session-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-3xl border border-border bg-surface shadow-[var(--shadow-elevated)] focus:outline-none"
      >
        <div className="flex items-center justify-between border-b border-border bg-editorial-atmosphere px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <CalendarPlus className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2
                id="new-session-title"
                className="font-serif text-xl font-semibold text-foreground"
              >
                Nova sessão
              </h2>
              <p className="text-xs text-muted-foreground">
                Agendamento avulso ou série recorrente com checagem de conflitos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {patients.length === 0 ? (
            <div className="space-y-4 text-center py-6">
              <p className="text-sm text-muted-foreground">
                Você ainda não possui pacientes ativos cadastrados para agendar
                uma sessão.
              </p>
              <Link href="/pacientes/novo">
                <Button>Cadastrar primeiro paciente</Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

              <div>
                <FieldLabel htmlFor="ns_patientId">Paciente *</FieldLabel>
                <select
                  id="ns_patientId"
                  required
                  value={patientId}
                  onChange={(e) => handlePatientSelect(e.target.value)}
                  className="flex h-10 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.socialName ? `${p.socialName} (${p.fullName})` : p.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <FieldLabel htmlFor="ns_date">Data *</FieldLabel>
                  <Input
                    id="ns_date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="ns_startTime">Horário *</FieldLabel>
                  <Input
                    id="ns_startTime"
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="ns_durationMin">Duração (min) *</FieldLabel>
                  <Input
                    id="ns_durationMin"
                    type="number"
                    min={15}
                    max={240}
                    required
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel>Modalidade *</FieldLabel>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModality("ONLINE")}
                      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer ${
                        modality === "ONLINE"
                          ? "border-primary bg-accent text-accent-foreground"
                          : "border-border bg-surface text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Video className="h-3.5 w-3.5" />
                      Online
                    </button>
                    <button
                      type="button"
                      onClick={() => setModality("IN_PERSON")}
                      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer ${
                        modality === "IN_PERSON"
                          ? "border-primary bg-accent text-accent-foreground"
                          : "border-border bg-surface text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Presencial
                    </button>
                  </div>
                </div>
                <div>
                  <FieldLabel htmlFor="ns_priceBrl">Valor da sessão (R$) *</FieldLabel>
                  <Input
                    id="ns_priceBrl"
                    required
                    className="font-mono"
                    value={priceBrl}
                    onChange={(e) => setPriceBrl(e.target.value)}
                    placeholder="180,00"
                  />
                </div>
              </div>

              {modality === "ONLINE" ? (
                <div>
                  <FieldLabel htmlFor="ns_telehealthUrl">
                    Link de teleconsulta (Meet / Zoom / Teams)
                  </FieldLabel>
                  <Input
                    id="ns_telehealthUrl"
                    type="url"
                    value={telehealthUrl}
                    onChange={(e) => setTelehealthUrl(e.target.value)}
                    placeholder="https://meet.google.com/..."
                  />
                </div>
              ) : null}

              <div className="rounded-2xl border border-border bg-surface-muted/45 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Repeat className="h-4 w-4 text-primary" />
                  Recorrência
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: "NONE", label: "Avulsa" },
                      { key: "WEEKLY", label: "Semanal" },
                      { key: "BIWEEKLY", label: "Quinzenal" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setRecurrence(opt.key)}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        recurrence === opt.key
                          ? "border-primary bg-accent text-accent-foreground"
                          : "border-border bg-surface text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {recurrence !== "NONE" ? (
                  <div className="grid gap-3 sm:grid-cols-2 pt-1">
                    <div>
                      <FieldLabel htmlFor="ns_endMode">Encerrar série por</FieldLabel>
                      <select
                        id="ns_endMode"
                        value={endMode}
                        onChange={(e) =>
                          setEndMode(e.target.value as "COUNT" | "DATE")
                        }
                        className="flex h-10 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground"
                      >
                        <option value="COUNT">Quantidade de sessões</option>
                        <option value="DATE">Data final</option>
                      </select>
                    </div>
                    {endMode === "COUNT" ? (
                      <div>
                        <FieldLabel htmlFor="ns_occurrences">
                          Quantidade (2 a 52)
                        </FieldLabel>
                        <Input
                          id="ns_occurrences"
                          type="number"
                          min={2}
                          max={52}
                          required
                          value={occurrencesCount}
                          onChange={(e) => setOccurrencesCount(e.target.value)}
                        />
                      </div>
                    ) : (
                      <div>
                        <FieldLabel htmlFor="ns_endsOn">Data final *</FieldLabel>
                        <Input
                          id="ns_endsOn"
                          type="date"
                          required
                          min={date}
                          value={endsOn}
                          onChange={(e) => setEndsOn(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/70">
                <Button type="button" variant="ghost" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  {submitting
                    ? "Agendando..."
                    : recurrence === "NONE"
                      ? "Agendar sessão"
                      : "Criar série na agenda"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

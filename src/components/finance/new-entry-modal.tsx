"use client";

import { useState } from "react";
import { Loader2, PlusCircle, X } from "lucide-react";
import {
  AlertBanner,
  Button,
  FieldLabel,
  Input,
  Textarea,
} from "@/components/ui/primitives";
import { createManualFinancialEntry } from "@/modules/finance/service";
import { createManualFinancialEntrySchema } from "@/modules/finance/validators";
import type { SelectablePatientOption } from "@/modules/scheduling/service";

export function NewEntryModal({
  open,
  userId,
  organizationId,
  defaultDueDate,
  defaultPriceBrl,
  patients,
  onClose,
  onCreated,
}: {
  open: boolean;
  userId: string;
  organizationId: string;
  defaultDueDate: string;
  defaultPriceBrl: string;
  patients: SelectablePatientOption[];
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const [patientId, setPatientId] = useState(patients[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [amountBrl, setAmountBrl] = useState(defaultPriceBrl);
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = createManualFinancialEntrySchema.safeParse({
      patientId: patientId || patients[0]?.id || "",
      description,
      amountBrl,
      dueDate,
      notes,
    });

    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Verifique os dados informados.",
      );
      return;
    }

    setBusy(true);
    try {
      await createManualFinancialEntry({ userId, organizationId }, parsed.data);
      setDescription("");
      setNotes("");
      await onCreated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar a cobrança.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-entry-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-primary" />
            <h2
              id="new-entry-title"
              className="font-serif text-xl font-semibold text-foreground"
            >
              Nova Cobrança Avulsa
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

          {patients.length === 0 ? (
            <AlertBanner tone="warning">
              Cadastre ao menos um paciente antes de registrar uma cobrança.
            </AlertBanner>
          ) : (
            <>
              <div>
                <FieldLabel htmlFor="fe_patient">Paciente *</FieldLabel>
                <select
                  id="fe_patient"
                  value={patientId || patients[0]?.id || ""}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.socialName ? `${p.socialName} (${p.fullName})` : p.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel htmlFor="fe_desc">Descrição *</FieldLabel>
                <Input
                  id="fe_desc"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: Avaliação psicológica / Devolutiva / Sessão extra"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="fe_amount">Valor (R$) *</FieldLabel>
                  <Input
                    id="fe_amount"
                    required
                    value={amountBrl}
                    onChange={(e) => setAmountBrl(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="fe_due">Vencimento *</FieldLabel>
                  <Input
                    id="fe_due"
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="fe_notes">Observações (opcional)</FieldLabel>
                <Textarea
                  id="fe_notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Informações internas de controle..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Salvar cobrança
                </Button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}

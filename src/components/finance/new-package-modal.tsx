"use client";

import { useState } from "react";
import { Loader2, PackagePlus, X } from "lucide-react";
import {
  AlertBanner,
  Button,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";
import type { BillingPackageType } from "@/lib/firebase/types";
import { createBillingPackage } from "@/modules/finance/service";
import { createBillingPackageSchema } from "@/modules/finance/validators";
import type { SelectablePatientOption } from "@/modules/scheduling/service";

export function NewPackageModal({
  open,
  userId,
  organizationId,
  defaultMonthKey,
  defaultDueDate,
  patients,
  onClose,
  onCreated,
}: {
  open: boolean;
  userId: string;
  organizationId: string;
  defaultMonthKey: string;
  defaultDueDate: string;
  patients: SelectablePatientOption[];
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const [patientId, setPatientId] = useState(patients[0]?.id ?? "");
  const [type, setType] = useState<BillingPackageType>("SESSION_PACKAGE");
  const [title, setTitle] = useState("Pacote 4 sessões");
  const [referenceMonth, setReferenceMonth] = useState(defaultMonthKey);
  const [totalSessions, setTotalSessions] = useState("4");
  const [totalPriceBrl, setTotalPriceBrl] = useState("600,00");
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [expiresOn, setExpiresOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function handleTypeChange(next: BillingPackageType) {
    setType(next);
    if (next === "SESSION_PACKAGE") {
      setTitle("Pacote 4 sessões");
      setTotalSessions("4");
    } else {
      setTitle(`Mensalidade ${referenceMonth}`);
      setTotalSessions("");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = createBillingPackageSchema.safeParse({
      patientId: patientId || patients[0]?.id || "",
      type,
      title,
      referenceMonth: referenceMonth || undefined,
      totalSessions: totalSessions.trim() ? Number(totalSessions) : null,
      totalPriceBrl,
      dueDate,
      expiresOn: expiresOn || undefined,
    });

    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Verifique os dados informados.",
      );
      return;
    }

    setBusy(true);
    try {
      await createBillingPackage({ userId, organizationId }, parsed.data);
      await onCreated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível criar o pacote.",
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
      aria-labelledby="new-package-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-primary" />
            <h2
              id="new-package-title"
              className="font-serif text-xl font-semibold text-foreground"
            >
              Novo Pacote ou Mensalidade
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
              Cadastre ao menos um paciente ativo antes de criar um pacote.
            </AlertBanner>
          ) : (
            <>
              <div>
                <FieldLabel htmlFor="pkg_patient">Paciente *</FieldLabel>
                <select
                  id="pkg_patient"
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

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "SESSION_PACKAGE", label: "Pacote de sessões" },
                    { id: "MONTHLY_PLAN", label: "Mensalidade fixa" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleTypeChange(opt.id)}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      type === opt.id
                        ? "border-primary bg-accent text-accent-foreground"
                        : "border-border bg-surface text-muted-foreground hover:bg-surface-muted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div>
                <FieldLabel htmlFor="pkg_title">Descrição / Título *</FieldLabel>
                <Input
                  id="pkg_title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Pacote 4 sessões ou Mensalidade Julho"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="pkg_price">Valor total (R$) *</FieldLabel>
                  <Input
                    id="pkg_price"
                    required
                    value={totalPriceBrl}
                    onChange={(e) => setTotalPriceBrl(e.target.value)}
                    placeholder="600,00"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="pkg_due">Vencimento *</FieldLabel>
                  <Input
                    id="pkg_due"
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="pkg_sessions">
                    {type === "SESSION_PACKAGE"
                      ? "Qtd. de sessões *"
                      : "Limite de sessões (opcional)"}
                  </FieldLabel>
                  <Input
                    id="pkg_sessions"
                    type="number"
                    min={1}
                    max={52}
                    required={type === "SESSION_PACKAGE"}
                    value={totalSessions}
                    onChange={(e) => setTotalSessions(e.target.value)}
                    placeholder={
                      type === "SESSION_PACKAGE" ? "4" : "Ilimitado no mês"
                    }
                  />
                </div>

                {type === "MONTHLY_PLAN" ? (
                  <div>
                    <FieldLabel htmlFor="pkg_month">
                      Mês de competência
                    </FieldLabel>
                    <Input
                      id="pkg_month"
                      type="month"
                      value={referenceMonth}
                      onChange={(e) => setReferenceMonth(e.target.value)}
                    />
                  </div>
                ) : (
                  <div>
                    <FieldLabel htmlFor="pkg_exp">
                      Validade (opcional)
                    </FieldLabel>
                    <Input
                      id="pkg_exp"
                      type="date"
                      value={expiresOn}
                      onChange={(e) => setExpiresOn(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <p className="text-xs text-muted-foreground rounded-lg bg-surface-muted/50 px-3 py-2">
                Será gerado <strong>1 lançamento financeiro</strong> no valor
                informado. As próximas sessões realizadas deste paciente
                consumirão créditos deste pacote automaticamente, sem cobrança
                duplicada.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Criar pacote
                </Button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}

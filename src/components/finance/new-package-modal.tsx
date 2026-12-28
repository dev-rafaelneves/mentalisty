"use client";

import { useState } from "react";
import { Loader2, PackagePlus, X } from "lucide-react";
import {
  AlertBanner,
  Button,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";
import { useDialogAccessibility } from "@/components/ui/use-dialog-a11y";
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
  const dialogRef = useDialogAccessibility({ open, onClose });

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-package-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-lg rounded-3xl border border-border bg-surface shadow-[var(--shadow-elevated)] overflow-hidden focus:outline-none"
      >
        <div className="flex items-center justify-between border-b border-border bg-editorial-atmosphere px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <PackagePlus className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-terracotta">
                Financeiro
              </p>
              <h2
                id="new-package-title"
                className="font-serif text-xl font-semibold text-foreground"
              >
                Novo Pacote ou Mensalidade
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
                  className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.socialName
                        ? `${p.socialName} (${p.fullName})`
                        : p.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-surface-muted/55 p-1">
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
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      type === opt.id
                        ? "bg-primary text-primary-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div>
                <FieldLabel htmlFor="pkg_title">
                  Descrição / Título *
                </FieldLabel>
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
                  <FieldLabel htmlFor="pkg_price">
                    Valor total (R$) *
                  </FieldLabel>
                  <Input
                    id="pkg_price"
                    inputMode="decimal"
                    required
                    value={totalPriceBrl}
                    onChange={(e) => setTotalPriceBrl(e.target.value)}
                    placeholder="600,00"
                    className="font-mono"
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
                    className="font-mono"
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
                    className="font-mono"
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
                      className="font-mono"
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
                      className="font-mono"
                    />
                  </div>
                )}
              </div>

              <p className="text-xs text-muted-foreground rounded-xl border border-border/80 bg-surface-muted/45 px-3.5 py-2.5 leading-relaxed">
                Será gerado <strong className="text-foreground">1 lançamento financeiro</strong>{" "}
                no valor informado. As próximas sessões realizadas deste
                paciente consumirão créditos deste pacote automaticamente, sem
                cobrança duplicada.
              </p>

              <div className="flex justify-end gap-2 pt-2 border-t border-border/70">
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

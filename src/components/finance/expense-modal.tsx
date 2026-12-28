"use client";

import { useEffect, useState } from "react";
import { Loader2, ReceiptText, X } from "lucide-react";
import {
  AlertBanner,
  Button,
  Input,
} from "@/components/ui/primitives";
import { useDialogAccessibility } from "@/components/ui/use-dialog-a11y";
import type { ClinicExpenseDoc, ExpenseCategory } from "@/lib/firebase/types";
import {
  createClinicExpense,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_META,
  updateClinicExpense,
} from "@/modules/finance/expenses";

interface ExpensePreset {
  label: string;
  category: ExpenseCategory;
  description: string;
  deductible: boolean;
  isRecurringFixed: boolean;
}

const EXPENSE_PRESETS: ExpensePreset[] = [
  {
    label: "Aluguel de sala",
    category: "RENT_SUBLEASE",
    description: "Aluguel / sublocação da sala de atendimento",
    deductible: true,
    isRecurringFixed: true,
  },
  {
    label: "Internet / Energia",
    category: "UTILITIES_INTERNET",
    description: "Internet fibra e energia do consultório",
    deductible: true,
    isRecurringFixed: true,
  },
  {
    label: "Anuidade CRP",
    category: "CRP_COUNCIL",
    description: "Anuidade Conselho Regional de Psicologia (CRP)",
    deductible: true,
    isRecurringFixed: false,
  },
  {
    label: "Supervisão clínica",
    category: "SUPERVISION_TRAINING",
    description: "Supervisão clínica individual",
    deductible: true,
    isRecurringFixed: true,
  },
  {
    label: "Software / Prontuário",
    category: "SOFTWARE_TOOLS",
    description: "Assinatura de software clínico / teleconsulta",
    deductible: true,
    isRecurringFixed: true,
  },
];

export function ExpenseModal({
  open,
  userId,
  organizationId,
  defaultPaidDate,
  editingExpense,
  onClose,
  onSaved,
}: {
  open: boolean;
  userId: string;
  organizationId: string;
  defaultPaidDate: string;
  editingExpense: ClinicExpenseDoc | null;
  onClose: () => void;
  onSaved: (mode: "created" | "updated") => Promise<void>;
}) {
  const [category, setCategory] = useState<ExpenseCategory>("RENT_SUBLEASE");
  const [description, setDescription] = useState("");
  const [amountBrl, setAmountBrl] = useState("");
  const [paidDate, setPaidDate] = useState(defaultPaidDate);
  const [deductible, setDeductible] = useState(true);
  const [isRecurringFixed, setIsRecurringFixed] = useState(false);
  const [supplierName, setSupplierName] = useState("");
  const [receiptRef, setReceiptRef] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useDialogAccessibility({ open, onClose });

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingExpense) {
      setCategory(editingExpense.category);
      setDescription(editingExpense.description);
      setAmountBrl(
        (editingExpense.amountCents / 100).toFixed(2).replace(".", ","),
      );
      setPaidDate(editingExpense.paidDate);
      setDeductible(editingExpense.deductible);
      setIsRecurringFixed(editingExpense.isRecurringFixed);
      setSupplierName(editingExpense.supplierName ?? "");
      setReceiptRef(editingExpense.receiptRef ?? "");
      setNotes(editingExpense.notes ?? "");
    } else {
      setCategory("RENT_SUBLEASE");
      setDescription("");
      setAmountBrl("");
      setPaidDate(defaultPaidDate);
      setDeductible(true);
      setIsRecurringFixed(false);
      setSupplierName("");
      setReceiptRef("");
      setNotes("");
    }
  }, [open, editingExpense, defaultPaidDate]);

  if (!open) return null;

  function applyPreset(preset: ExpensePreset) {
    setCategory(preset.category);
    setDescription(preset.description);
    setDeductible(preset.deductible);
    setIsRecurringFixed(preset.isRecurringFixed);
  }

  function handleCategoryChange(nextCategory: ExpenseCategory) {
    setCategory(nextCategory);
    if (!editingExpense) {
      setDeductible(EXPENSE_CATEGORY_META[nextCategory].defaultDeductible);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        paidDate,
        category,
        description,
        amountBrl,
        deductible,
        isRecurringFixed,
        supplierName,
        receiptRef,
        notes,
      };
      if (editingExpense) {
        await updateClinicExpense(
          { userId, organizationId },
          editingExpense.id,
          payload,
        );
        await onSaved("updated");
      } else {
        await createClinicExpense({ userId, organizationId }, payload);
        await onSaved("created");
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a despesa no Livro-Caixa.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-border bg-surface shadow-2xl focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border bg-editorial-atmosphere px-6 py-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-terracotta inline-flex items-center gap-1.5">
              <ReceiptText className="h-3.5 w-3.5" />
              Livro-Caixa · Carnê-Leão
            </p>
            <h2
              id="expense-modal-title"
              className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-foreground"
            >
              {editingExpense ? "Editar despesa" : "Nova despesa do consultório"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {!editingExpense ? (
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Atalhos rápidos
              </span>
              <div className="flex flex-wrap gap-1.5">
                {EXPENSE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="rounded-full border border-border bg-surface-muted/70 px-3 py-1 text-xs font-medium text-foreground hover:border-primary/40 hover:bg-accent transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

          <div>
            <label
              htmlFor="expense-category"
              className="block text-xs font-semibold text-foreground"
            >
              Categoria (Carnê-Leão)
            </label>
            <select
              id="expense-category"
              value={category}
              onChange={(e) =>
                handleCategoryChange(e.target.value as ExpenseCategory)
              }
              className="mt-1 flex h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {EXPENSE_CATEGORY_META[cat].label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {EXPENSE_CATEGORY_META[category].hint}
            </p>
          </div>

          <div>
            <label
              htmlFor="expense-description"
              className="block text-xs font-semibold text-foreground"
            >
              Descrição da despesa *
            </label>
            <Input
              id="expense-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Aluguel da sala comercial — mês atual"
              required
              maxLength={160}
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="expense-amount"
                className="block text-xs font-semibold text-foreground"
              >
                Valor pago (R$) *
              </label>
              <Input
                id="expense-amount"
                value={amountBrl}
                onChange={(e) => setAmountBrl(e.target.value)}
                placeholder="Ex.: 650,00"
                required
                className="mt-1 font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="expense-date"
                className="block text-xs font-semibold text-foreground"
              >
                Data do pagamento *
              </label>
              <Input
                id="expense-date"
                type="date"
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                required
                className="mt-1 font-mono"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface-muted/45 p-3.5 space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={deductible}
                onChange={(e) => setDeductible(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
              />
              <span className="text-xs leading-relaxed text-foreground">
                <strong className="font-semibold">
                  Dedutível no Livro-Caixa (Carnê-Leão)
                </strong>
                <span className="block text-[11px] text-muted-foreground">
                  Abate da base mensal estimada no Resumo Anual para o contador.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isRecurringFixed}
                onChange={(e) => setIsRecurringFixed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
              />
              <span className="text-xs leading-relaxed text-foreground">
                <strong className="font-semibold">Despesa fixa mensal</strong>
                <span className="block text-[11px] text-muted-foreground">
                  Permite replicar automaticamente no próximo mês com 1 clique.
                </span>
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="expense-supplier"
                className="block text-xs font-semibold text-foreground"
              >
                Fornecedor / Beneficiário (opcional)
              </label>
              <Input
                id="expense-supplier"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Ex.: Imobiliária Central / Vivo"
                maxLength={120}
                className="mt-1"
              />
            </div>
            <div>
              <label
                htmlFor="expense-ref"
                className="block text-xs font-semibold text-foreground"
              >
                Nº Nota / Recibo (opcional)
              </label>
              <Input
                id="expense-ref"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder="Ex.: NF 4821"
                maxLength={80}
                className="mt-1 font-mono"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="expense-notes"
              className="block text-xs font-semibold text-foreground"
            >
              Observações (opcional)
            </label>
            <Input
              id="expense-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Informações úteis para conferência contábil"
              maxLength={500}
              className="mt-1"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              {editingExpense ? "Salvar alterações" : "Registrar despesa"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  Archive,
  BookOpenCheck,
  Calculator,
  CheckCircle2,
  CopyPlus,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  Repeat,
  RotateCcw,
  Search,
  TrendingDown,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Input,
} from "@/components/ui/primitives";
import { ExpenseModal } from "@/components/finance/expense-modal";
import type { ClinicExpenseDoc, ExpenseCategory } from "@/lib/firebase/types";
import { formatCentsToBrl } from "@/lib/validators";
import {
  archiveClinicExpense,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_META,
  repeatFixedExpensesFromPreviousMonth,
  type ExpenseMonthlySummary,
} from "@/modules/finance/expenses";
import {
  formatDateKeyBr,
  formatMonthLabelPtBr,
  shiftMonthKey,
} from "@/modules/finance/validators";

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? `${count} ${singular}` : `${count} ${plural}`;
}

export function CashbookPanel({
  userId,
  organizationId,
  monthKey,
  todayDateKey,
  receivedCents,
  expenses,
  summary,
  loading,
  onReload,
}: {
  userId: string;
  organizationId: string;
  monthKey: string;
  todayDateKey: string;
  receivedCents: number;
  expenses: ClinicExpenseDoc[];
  summary: ExpenseMonthlySummary;
  loading: boolean;
  onReload: () => Promise<void>;
}) {
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | ExpenseCategory
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ClinicExpenseDoc | null>(
    null,
  );
  const [repeating, setRepeating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const defaultPaidDate = useMemo(() => {
    if (todayDateKey.startsWith(monthKey)) return todayDateKey;
    return `${monthKey}-05`;
  }, [monthKey, todayDateKey]);

  const estimatedTaxableBaseCents = Math.max(
    0,
    receivedCents - summary.deductibleExpensesCents,
  );
  const netResultCents = receivedCents - summary.totalExpensesCents;

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (!showArchived && exp.archivedAt) return false;
      if (categoryFilter !== "ALL" && exp.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        exp.description.toLowerCase().includes(q) ||
        (exp.supplierName?.toLowerCase().includes(q) ?? false) ||
        (exp.receiptRef?.toLowerCase().includes(q) ?? false) ||
        EXPENSE_CATEGORY_META[exp.category].label.toLowerCase().includes(q)
      );
    });
  }, [expenses, showArchived, categoryFilter, searchQuery]);

  async function handleRepeatFixed() {
    setError(null);
    setNotice(null);
    setRepeating(true);
    try {
      const res = await repeatFixedExpensesFromPreviousMonth(
        { userId, organizationId },
        monthKey,
      );
      const prevLabel = formatMonthLabelPtBr(res.previousMonthKey);
      if (res.createdCount === 0 && res.skippedCount === 0) {
        setNotice(
          `Nenhuma despesa fixa mensal encontrada em ${prevLabel}. Marque "Despesa fixa mensal" ao cadastrar seus custos recorrentes.`,
        );
      } else if (res.createdCount === 0 && res.skippedCount > 0) {
        setNotice(
          `Todas as despesas fixas de ${prevLabel} (${res.skippedCount}) já constam neste mês — nenhuma duplicata foi criada.`,
        );
      } else {
        setNotice(
          `${pluralize(res.createdCount, "despesa fixa repetida", "despesas fixas repetidas")} de ${prevLabel}${
            res.skippedCount > 0
              ? ` (${pluralize(res.skippedCount, "já existente ignorada", "já existentes ignoradas")})`
              : ""
          }.`,
        );
      }
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível repetir as despesas fixas.",
      );
    } finally {
      setRepeating(false);
    }
  }

  async function handleToggleArchive(expense: ClinicExpenseDoc) {
    setError(null);
    setNotice(null);
    setBusyId(expense.id);
    try {
      const nextArchived = !expense.archivedAt;
      await archiveClinicExpense(
        { userId, organizationId },
        expense.id,
        nextArchived,
      );
      setNotice(
        nextArchived
          ? "Despesa arquivada no histórico contábil (sem exclusão física)."
          : "Despesa restaurada no Livro-Caixa.",
      );
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao atualizar despesa.",
      );
    } finally {
      setBusyId(null);
    }
  }

  const prevMonthLabel = formatMonthLabelPtBr(shiftMonthKey(monthKey, -1));

  return (
    <div className="space-y-4">
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {notice ? (
        <AlertBanner tone="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
        </AlertBanner>
      ) : null}

      {/* Monthly Cashbook KPI Strip */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="pt-4 pb-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground inline-flex items-center gap-1.5">
                <TrendingDown className="h-3.5 w-3.5 text-terracotta" />
                Despesas do mês
              </span>
              <Badge tone="neutral">
                {pluralize(summary.activeCount, "item", "itens")}
              </Badge>
            </div>
            <p className="font-mono text-xl font-semibold text-foreground tabular-nums">
              {loading ? "—" : formatCentsToBrl(summary.totalExpensesCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {pluralize(summary.fixedCount, "fixa mensal", "fixas mensais")}
            </p>
          </CardBody>
        </Card>

        <Card className="border-primary/25 bg-accent/35">
          <CardBody className="pt-4 pb-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-primary inline-flex items-center gap-1.5">
                <BookOpenCheck className="h-3.5 w-3.5" />
                Dedutíveis Livro-Caixa
              </span>
              <Badge tone="sage">Carnê-Leão</Badge>
            </div>
            <p className="font-mono text-xl font-semibold text-foreground tabular-nums">
              {loading
                ? "—"
                : formatCentsToBrl(summary.deductibleExpensesCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Outras não dedutíveis:{" "}
              <span className="font-mono">
                {formatCentsToBrl(summary.nonDeductibleExpensesCents)}
              </span>
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-4 pb-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground inline-flex items-center gap-1.5">
                <Calculator className="h-3.5 w-3.5" />
                Base Estim. Carnê-Leão
              </span>
            </div>
            <p className="font-mono text-xl font-semibold text-foreground tabular-nums">
              {loading ? "—" : formatCentsToBrl(estimatedTaxableBaseCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Recebido − despesas dedutíveis
            </p>
          </CardBody>
        </Card>

        <Card
          className={
            netResultCents < 0
              ? "border-red-200/90 bg-red-50/35 dark:border-red-900/60 dark:bg-red-950/30"
              : "border-emerald-200/90 bg-emerald-50/35 dark:border-emerald-900/60 dark:bg-emerald-950/30"
          }
        >
          <CardBody className="pt-4 pb-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-foreground inline-flex items-center gap-1.5">
                Resultado Líquido
              </span>
              <Badge tone={netResultCents < 0 ? "danger" : "success"}>
                {netResultCents < 0 ? "Negativo" : "Positivo"}
              </Badge>
            </div>
            <p className="font-mono text-xl font-semibold text-foreground tabular-nums">
              {loading ? "—" : formatCentsToBrl(netResultCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Recebido − total de despesas
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Main Cashbook List Card */}
      <Card className="overflow-hidden">
        <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-terracotta">
                Livro-Caixa · Despesas do Consultório
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground mt-0.5">
                Despesas — {formatMonthLabelPtBr(monthKey)}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground max-w-2xl">
                Registre aluguel, CRP, supervisão, internet e insumos. Despesas
                marcadas como <strong>fixa mensal</strong> podem ser repetidas
                com 1 clique a partir de {prevMonthLabel}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={repeating || loading}
                onClick={handleRepeatFixed}
              >
                {repeating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CopyPlus className="h-4 w-4" />
                )}
                Repetir fixas do mês anterior
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingExpense(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Nova despesa
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardBody className="pt-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por descrição, fornecedor ou NF..."
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por categoria"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as "ALL" | ExpenseCategory)
                }
                className="flex h-9 rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
              >
                <option value="ALL">Todas as categorias</option>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>

              {summary.archivedCount > 0 ? (
                <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none px-2">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-border accent-primary"
                  />
                  Mostrar arquivadas ({summary.archivedCount})
                </label>
              ) : null}
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground border-t border-border/70">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Carregando despesas do Livro-Caixa...
            </div>
          ) : filteredExpenses.length === 0 ? (
            <div className="py-14 text-center space-y-2.5 border-t border-border/70">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                <ReceiptText className="h-5 w-5" />
              </div>
              <p className="font-serif text-lg font-semibold text-foreground">
                Nenhuma despesa registrada em {formatMonthLabelPtBr(monthKey)}
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Adicione seus custos operacionais (aluguel, internet, CRP,
                supervisão) ou clique em{" "}
                <strong>Repetir fixas do mês anterior</strong> para importar sua
                estrutura recorrente.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/80 border-t border-border/70">
              {filteredExpenses.map((exp) => {
                const catMeta =
                  EXPENSE_CATEGORY_META[exp.category] ??
                  EXPENSE_CATEGORY_META.OTHER;
                const isBusy = busyId === exp.id;
                const isArchived = Boolean(exp.archivedAt);

                return (
                  <div
                    key={exp.id}
                    className={`py-4 px-2 -mx-2 rounded-2xl transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                      isArchived
                        ? "opacity-60 bg-surface-muted/35"
                        : "hover:bg-surface-muted/35"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          {exp.description}
                        </span>
                        <Badge tone="neutral">{catMeta.shortLabel}</Badge>
                        {exp.deductible ? (
                          <Badge tone="sage">Dedutível</Badge>
                        ) : (
                          <Badge tone="warning">Não dedutível</Badge>
                        )}
                        {exp.isRecurringFixed ? (
                          <Badge tone="neutral">
                            <span className="inline-flex items-center gap-1">
                              <Repeat className="h-3 w-3" />
                              Fixa mensal
                            </span>
                          </Badge>
                        ) : null}
                        {isArchived ? (
                          <Badge tone="neutral">Arquivada</Badge>
                        ) : null}
                      </div>

                      <p className="text-xs text-muted-foreground">
                        Pago em{" "}
                        <span className="font-mono">
                          {formatDateKeyBr(exp.paidDate)}
                        </span>
                        {exp.supplierName ? ` · ${exp.supplierName}` : ""}
                        {exp.receiptRef ? (
                          <>
                            {" "}
                            · Ref.{" "}
                            <span className="font-mono">{exp.receiptRef}</span>
                          </>
                        ) : null}
                        {exp.notes ? ` · ${exp.notes}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="font-mono text-base font-semibold text-foreground tabular-nums mr-1.5">
                        {formatCentsToBrl(exp.amountCents)}
                      </span>

                      {!isArchived ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingExpense(exp);
                            setModalOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </Button>
                      ) : null}

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleToggleArchive(exp)}
                      >
                        {isArchived ? (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restaurar
                          </>
                        ) : (
                          <>
                            <Archive className="h-3.5 w-3.5" />
                            Arquivar
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      <ExpenseModal
        open={modalOpen}
        userId={userId}
        organizationId={organizationId}
        defaultPaidDate={defaultPaidDate}
        editingExpense={editingExpense}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        onSaved={async (mode) => {
          setNotice(
            mode === "updated"
              ? "Despesa atualizada no Livro-Caixa."
              : "Despesa registrada no Livro-Caixa com sucesso.",
          );
          await onReload();
        }}
      />
    </div>
  );
}

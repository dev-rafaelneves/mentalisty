"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Printer,
  ShieldCheck,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from "@/components/ui/primitives";
import { FinanceAnalyticsStrip } from "@/components/analytics/finance-analytics-strip";
import { formatCentsToBrl } from "@/lib/validators";
import {
  auditAnnualReportPdfExport,
  exportAnnualFinanceCsv,
  getAnnualFinanceReport,
  type AnnualFinanceReport,
} from "@/modules/finance/expenses";
import {
  downloadCsvFile,
  openAnnualReportPrintWindow,
} from "@/modules/finance/print-documents";

export function AnnualReportPanel({
  userId,
  organizationId,
  initialYear,
  refreshVersion,
}: {
  userId: string;
  organizationId: string;
  initialYear: number;
  refreshVersion: number;
}) {
  const [year, setYear] = useState(initialYear);
  const [report, setReport] = useState<AnnualFinanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAnnual = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAnnualFinanceReport({ userId, organizationId }, year);
      setReport(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar o Resumo Anual.",
      );
    } finally {
      setLoading(false);
    }
  }, [userId, organizationId, year]);

  useEffect(() => {
    void loadAnnual();
  }, [loadAnnual, refreshVersion]);

  async function handleExportCsv() {
    setError(null);
    setNotice(null);
    setExportingCsv(true);
    try {
      const res = await exportAnnualFinanceCsv({ userId, organizationId }, year);
      downloadCsvFile(`mentalisty-resumo-anual-irpf-${year}.csv`, res.csvContent);
      setNotice(`CSV anual de ${year} baixado para o Excel / Contador.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao exportar CSV anual.",
      );
    } finally {
      setExportingCsv(false);
    }
  }

  async function handlePrintPdf() {
    if (!report) return;
    setError(null);
    setNotice(null);
    setExportingPdf(true);
    try {
      const fresh = await getAnnualFinanceReport({ userId, organizationId }, year);
      setReport(fresh);
      const opened = openAnnualReportPrintWindow(fresh);
      if (!opened) {
        setError(
          "Não foi possível preparar a impressão do Relatório Anual neste navegador.",
        );
        return;
      }
      await auditAnnualReportPdfExport({ userId, organizationId }, fresh).catch(
        () => {},
      );
      setNotice(
        `Relatório Anual ${year} (PDF editorial M + Ψ) pronto para salvar ou enviar ao contador.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao gerar PDF anual.",
      );
    } finally {
      setExportingPdf(false);
    }
  }

  const totals = report?.totals ?? {
    grossReceivedCents: 0,
    receivedCount: 0,
    receitaSaudeLaunchedCount: 0,
    totalExpensesCents: 0,
    deductibleExpensesCents: 0,
    nonDeductibleExpensesCents: 0,
    taxableBaseCents: 0,
    netResultCents: 0,
  };

  return (
    <div className="space-y-5">
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {notice ? (
        <AlertBanner tone="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
        </AlertBanner>
      ) : null}

      <FinanceAnalyticsStrip
        organizationId={organizationId}
        refreshVersion={refreshVersion}
      />

      <Card className="overflow-hidden">
        <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                Consolidação 12 Meses · IRPF &amp; Contador
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground mt-0.5">
                Resumo Anual — {year}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground max-w-2xl leading-relaxed">
                Receita bruta recebida (regime de caixa), despesas dedutíveis do
                Livro-Caixa e resultado líquido consolidados mês a mês para
                envio ao contador.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex items-center rounded-xl border border-border bg-surface p-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setYear((y) => y - 1)}
                  aria-label="Ano anterior"
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-3 font-mono text-sm font-semibold text-foreground">
                  {year}
                </span>
                <button
                  type="button"
                  onClick={() => setYear((y) => y + 1)}
                  aria-label="Próximo ano"
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading || exportingCsv}
                onClick={handleExportCsv}
              >
                {exportingCsv ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                CSV Anual
              </Button>

              <Button
                type="button"
                size="sm"
                disabled={loading || exportingPdf || !report}
                onClick={handlePrintPdf}
              >
                {exportingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Printer className="h-3.5 w-3.5" />
                )}
                Relatório PDF (Contador)
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardBody className="pt-5 space-y-5">
          {/* 4 Annual KPI Cards */}
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/30 p-4 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-900 dark:text-emerald-300">
                Receita Bruta ({year})
              </span>
              <p className="font-mono text-xl font-semibold text-foreground tabular-nums">
                {loading ? "—" : formatCentsToBrl(totals.grossReceivedCents)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {totals.receivedCount} recebimentos · Receita Saúde:{" "}
                <span className="font-mono">
                  {totals.receitaSaudeLaunchedCount}/{totals.receivedCount}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-primary/25 bg-accent/35 p-4 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">
                Dedutíveis Livro-Caixa
              </span>
              <p className="font-mono text-xl font-semibold text-foreground tabular-nums">
                {loading
                  ? "—"
                  : formatCentsToBrl(totals.deductibleExpensesCents)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Outras desp.:{" "}
                <span className="font-mono">
                  {formatCentsToBrl(totals.nonDeductibleExpensesCents)}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface-muted/40 p-4 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Base Estim. Carnê-Leão
              </span>
              <p className="font-mono text-xl font-semibold text-foreground tabular-nums">
                {loading ? "—" : formatCentsToBrl(totals.taxableBaseCents)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Soma das bases mensais tributáveis
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-4 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Resultado Líquido Real
              </span>
              <p
                className={`font-mono text-xl font-semibold tabular-nums ${
                  totals.netResultCents < 0
                    ? "text-red-700 dark:text-red-300"
                    : "text-foreground"
                }`}
              >
                {loading ? "—" : formatCentsToBrl(totals.netResultCents)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Receita bruta − total de despesas
              </p>
            </div>
          </div>

          {/* 12-Month Consolidated Table */}
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Consolidando os 12 meses de {year}...
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted/75 text-muted-foreground uppercase tracking-[0.06em] text-[11px]">
                  <tr>
                    <th className="px-3.5 py-3 font-semibold">Mês</th>
                    <th className="px-3.5 py-3 font-semibold text-right">
                      Receita Bruta
                    </th>
                    <th className="px-3.5 py-3 font-semibold text-right">
                      Desp. Dedutíveis
                    </th>
                    <th className="px-3.5 py-3 font-semibold text-right">
                      Base Carnê-Leão
                    </th>
                    <th className="px-3.5 py-3 font-semibold text-right">
                      Outras Desp.
                    </th>
                    <th className="px-3.5 py-3 font-semibold text-right">
                      Resultado Líquido
                    </th>
                    <th className="px-3.5 py-3 font-semibold text-right">
                      Receita Saúde
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                  {(report?.months ?? []).map((m) => {
                    const hasActivity =
                      m.grossReceivedCents > 0 || m.totalExpensesCents > 0;
                    return (
                      <tr
                        key={m.monthKey}
                        className={
                          hasActivity
                            ? "hover:bg-surface-muted/35 transition-colors"
                            : "text-muted-foreground/65"
                        }
                      >
                        <td className="px-3.5 py-2.5 font-medium text-foreground whitespace-nowrap">
                          {m.monthLabel}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCentsToBrl(m.grossReceivedCents)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCentsToBrl(m.deductibleExpensesCents)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCentsToBrl(m.taxableBaseCents)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCentsToBrl(m.nonDeductibleExpensesCents)}
                        </td>
                        <td
                          className={`px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            m.netResultCents < 0
                              ? "text-red-700 dark:text-red-300"
                              : hasActivity
                                ? "text-emerald-800 dark:text-emerald-300"
                                : ""
                          }`}
                        >
                          {formatCentsToBrl(m.netResultCents)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {m.receivedCount > 0 ? (
                            <Badge
                              tone={
                                m.receitaSaudeLaunchedCount === m.receivedCount
                                  ? "success"
                                  : "warning"
                              }
                            >
                              {m.receitaSaudeLaunchedCount}/{m.receivedCount}
                            </Badge>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-accent/60 border-t-2 border-primary/30 text-foreground font-semibold">
                  <tr>
                    <td className="px-3.5 py-3">TOTAL {year}</td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCentsToBrl(totals.grossReceivedCents)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCentsToBrl(totals.deductibleExpensesCents)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCentsToBrl(totals.taxableBaseCents)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCentsToBrl(totals.nonDeductibleExpensesCents)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCentsToBrl(totals.netResultCents)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {totals.receitaSaudeLaunchedCount}/{totals.receivedCount}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* Category Breakdown */}
          {!loading && (report?.byCategory.length ?? 0) > 0 ? (
            <div className="rounded-2xl border border-border bg-surface-muted/35 p-4.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-base font-semibold text-foreground inline-flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Distribuição de Despesas por Categoria ({year})
                </h3>
                <span className="font-mono text-xs font-semibold text-muted-foreground">
                  Total: {formatCentsToBrl(totals.totalExpensesCents)}
                </span>
              </div>

              <div className="space-y-2.5">
                {report!.byCategory.map((cat) => {
                  const pct =
                    totals.totalExpensesCents > 0
                      ? Math.round(
                          (cat.totalCents / totals.totalExpensesCents) * 100,
                        )
                      : 0;
                  return (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-foreground">
                          {cat.label}{" "}
                          <span className="text-muted-foreground font-normal">
                            ({cat.count}x)
                          </span>
                        </span>
                        <span className="font-mono font-semibold text-foreground tabular-nums">
                          {formatCentsToBrl(cat.totalCents)}{" "}
                          <span className="text-muted-foreground font-normal">
                            ({pct}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-surface-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{ width: `${Math.max(2, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="rounded-2xl border border-border bg-surface-muted/40 px-4 py-3 text-xs text-muted-foreground flex items-start gap-2.5 leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <span>
              Este resumo apoia o fechamento contábil do Carnê-Leão e do IRPF
              anual com base nos lançamentos pagos e despesas registradas no
              Livro-Caixa. Confirme a dedutibilidade fiscal de cada categoria e
              mantenha os comprovantes originais junto ao seu contador.
            </span>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

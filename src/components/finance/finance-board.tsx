"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import * as Tabs from "@radix-ui/react-tabs";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  MessageCircle,
  Package,
  PackagePlus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Wallet,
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
import { NewEntryModal } from "@/components/finance/new-entry-modal";
import { NewPackageModal } from "@/components/finance/new-package-modal";
import type { PaymentMethod } from "@/lib/firebase/types";
import { formatCentsToBrl } from "@/lib/validators";
import { buildWhatsAppUrl, renderWhatsAppTemplate } from "@/lib/whatsapp";
import {
  downloadCsvFile,
  openReceiptPrintWindow,
} from "@/modules/finance/print-documents";
import {
  buildPaymentReceiptDocument,
  exportReceitaSaudeReport,
  markFinancialEntryPaid,
  markWhatsAppBillingSent,
  toggleReceitaSaudeLaunched,
  updateBillingPackageStatus,
  updateFinancialEntryStatus,
  type FinancialEntryView,
  type MonthlyFinanceOverview,
} from "@/modules/finance/service";
import {
  FINANCIAL_STATUS_META,
  formatDateKeyBr,
  formatMonthLabelPtBr,
  PACKAGE_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  shiftMonthKey,
  type FinancialDisplayStatus,
} from "@/modules/finance/validators";
import type { SelectablePatientOption } from "@/modules/scheduling/service";

export function FinanceBoard({
  userId,
  organizationId,
  todayDateKey,
  monthKey,
  onChangeMonth,
  overview,
  loading,
  patients,
  defaultSessionPriceCents,
  pixKey,
  pixRecipientName,
  whatsappBillingTemplate,
  onReload,
}: {
  userId: string;
  organizationId: string;
  todayDateKey: string;
  monthKey: string;
  onChangeMonth: (nextMonthKey: string) => void;
  overview: MonthlyFinanceOverview | null;
  loading: boolean;
  patients: SelectablePatientOption[];
  defaultSessionPriceCents: number;
  pixKey: string | null;
  pixRecipientName: string | null;
  whatsappBillingTemplate: string;
  onReload: () => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | FinancialDisplayStatus
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [packageModalOpen, setPackageModalOpen] = useState(false);
  const [entryModalOpen, setEntryModalOpen] = useState(false);

  // Quick pay inline state
  const [payingEntryId, setPayingEntryId] = useState<string | null>(null);
  const [payDate, setPayDate] = useState(todayDateKey);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("PIX");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Receita Saúde export state
  const [exportingCsv, setExportingCsv] = useState(false);
  const [copiedTsv, setCopiedTsv] = useState(false);

  const currentMonthKey = todayDateKey.slice(0, 7);
  const defaultPriceBrl = (defaultSessionPriceCents / 100)
    .toFixed(2)
    .replace(".", ",");

  function buildBillingWhatsAppUrl(entry: FinancialEntryView): string {
    const firstName = (entry.patientSocialName || entry.patientName).split(
      " ",
    )[0];
    const message = renderWhatsAppTemplate(whatsappBillingTemplate, {
      paciente: firstName,
      referencia: entry.description,
      valor: formatCentsToBrl(entry.amountCents),
      pix: pixKey || "(cadastre sua chave Pix em Configurações)",
      titular: pixRecipientName || "",
    });
    return buildWhatsAppUrl(entry.patientPhoneWhatsapp ?? "", message);
  }

  async function handleConfirmPaid(entryId: string) {
    setError(null);
    setNotice(null);
    setBusyId(entryId);
    try {
      await markFinancialEntryPaid(
        { userId, organizationId },
        entryId,
        {
          paidDate: payDate || todayDateKey,
          paymentMethod: payMethod,
        },
      );
      setPayingEntryId(null);
      setNotice("Pagamento registrado com sucesso.");
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível registrar o pagamento.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusChange(
    entryId: string,
    nextStatus: "PENDING" | "WAIVED",
  ) {
    setError(null);
    setNotice(null);
    setBusyId(entryId);
    try {
      await updateFinancialEntryStatus(
        { userId, organizationId },
        entryId,
        nextStatus,
      );
      setNotice(
        nextStatus === "WAIVED"
          ? "Lançamento marcado como isento/cancelado."
          : "Lançamento reaberto como pendente.",
      );
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao atualizar lançamento.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleWhatsAppClick(entryId: string) {
    await markWhatsAppBillingSent({ userId, organizationId }, entryId).catch(
      () => {},
    );
    await onReload();
  }

  async function handlePrintReceipt(entryId: string) {
    setError(null);
    setBusyId(entryId);
    try {
      const receiptDoc = await buildPaymentReceiptDocument(
        { userId, organizationId },
        entryId,
      );
      const opened = openReceiptPrintWindow(receiptDoc);
      if (!opened) {
        setError(
          "O navegador bloqueou a janela de impressão. Libere pop-ups para gerar o recibo.",
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível gerar o recibo.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleReceitaSaude(
    entryId: string,
    nextLaunched: boolean,
  ) {
    setError(null);
    setBusyId(entryId);
    try {
      await toggleReceitaSaudeLaunched(
        { userId, organizationId },
        entryId,
        nextLaunched,
      );
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao atualizar marcação do Receita Saúde.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleExportReceitaCsv() {
    setError(null);
    setExportingCsv(true);
    try {
      const report = await exportReceitaSaudeReport(
        { userId, organizationId },
        monthKey,
      );
      downloadCsvFile(`mentalisty-receita-saude-${monthKey}.csv`, report.csvContent);
      setNotice(
        `CSV do Receita Saúde exportado (${report.rowCount} lançamento(s)).`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao exportar CSV.",
      );
    } finally {
      setExportingCsv(false);
    }
  }

  async function handleCopyReceitaTsv() {
    setError(null);
    setExportingCsv(true);
    try {
      const report = await exportReceitaSaudeReport(
        { userId, organizationId },
        monthKey,
      );
      await navigator.clipboard?.writeText(report.tsvContent);
      setCopiedTsv(true);
      setTimeout(() => setCopiedTsv(false), 2500);
      setNotice("Tabela copiada! Cole diretamente no Excel ou Google Sheets.");
    } catch {
      setError("Não foi possível copiar para a área de transferência.");
    } finally {
      setExportingCsv(false);
    }
  }

  async function handlePackageStatus(
    packageId: string,
    status: "ACTIVE" | "ARCHIVED",
  ) {
    setError(null);
    setBusyId(packageId);
    try {
      await updateBillingPackageStatus(
        { userId, organizationId },
        packageId,
        status,
      );
      setNotice(
        status === "ARCHIVED"
          ? "Pacote arquivado com segurança."
          : "Pacote reativado.",
      );
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao atualizar pacote.",
      );
    } finally {
      setBusyId(null);
    }
  }

  const filteredEntries = useMemo(() => {
    const rows = overview?.entries ?? [];
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((e) => {
      if (statusFilter !== "ALL" && e.displayStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        e.patientName.toLowerCase().includes(q) ||
        (e.patientSocialName?.toLowerCase().includes(q) ?? false) ||
        e.description.toLowerCase().includes(q)
      );
    });
  }, [overview, statusFilter, searchQuery]);

  const receitaRows = overview?.receitaSaudeRows ?? [];
  const receitaLaunchedCount = receitaRows.filter(
    (r) => r.receitaSaudeLaunched,
  ).length;
  const receitaMissingCpfCount = receitaRows.filter(
    (r) => !r.payerCpfFormatted || !r.patientCpfFormatted,
  ).length;

  const summary = overview?.summary ?? {
    receivedCents: 0,
    pendingCents: 0,
    overdueCents: 0,
    projectedCents: 0,
    paidCount: 0,
    pendingCount: 0,
    overdueCount: 0,
    projectedSessionsCount: 0,
  };

  return (
    <div className="space-y-6">
      {/* Header & Month Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-foreground">
            Financeiro
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sessões, pacotes mensais, cobrança Pix no WhatsApp, recibos e apoio
            ao Receita Saúde.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-border bg-surface p-1">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(monthKey, -1))}
              aria-label="Mês anterior"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-sm font-semibold text-foreground min-w-[155px] text-center">
              {formatMonthLabelPtBr(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(monthKey, 1))}
              aria-label="Próximo mês"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {monthKey !== currentMonthKey ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChangeMonth(currentMonthKey)}
            >
              Mês atual
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPackageModalOpen(true)}
          >
            <PackagePlus className="h-4 w-4" />
            Novo pacote
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setEntryModalOpen(true)}
          >
            <Plus className="h-4 w-4" />
            Cobrança avulsa
          </Button>
        </div>
      </div>

      {!pixKey ? (
        <AlertBanner tone="warning" title="Chave Pix ainda não configurada">
          Cadastre sua Chave Pix em{" "}
          <Link
            href="/configuracoes"
            className="font-semibold underline hover:text-foreground"
          >
            Configurações → Consultório
          </Link>{" "}
          para que os botões de cobrança no WhatsApp já preencham seus dados
          bancários automaticamente.
        </AlertBanner>
      ) : null}

      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {notice ? (
        <AlertBanner tone="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {notice}
          </span>
        </AlertBanner>
      ) : null}

      {/* Monthly KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-emerald-200/80 bg-emerald-50/30">
          <CardBody className="pt-5 pb-4 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                Recebido no mês
              </span>
              <Badge tone="success">{summary.paidCount} pago(s)</Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {loading ? "..." : formatCentsToBrl(summary.receivedCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Regime de caixa (base Receita Saúde)
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-5 pb-4 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                A receber (Pendente)
              </span>
              <Badge tone="warning">{summary.pendingCount}</Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {loading ? "..." : formatCentsToBrl(summary.pendingCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Dentro do prazo de vencimento
            </p>
          </CardBody>
        </Card>

        <Card
          className={
            summary.overdueCents > 0
              ? "border-red-200 bg-red-50/30"
              : undefined
          }
        >
          <CardBody className="pt-5 pb-4 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Em atraso
              </span>
              <Badge tone={summary.overdueCount > 0 ? "danger" : "neutral"}>
                {summary.overdueCount}
              </Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {loading ? "..." : formatCentsToBrl(summary.overdueCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Vencimento anterior a hoje
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-5 pb-4 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Previsto (Agenda)
              </span>
              <Badge tone="sage">{summary.projectedSessionsCount} sessões</Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {loading ? "..." : formatCentsToBrl(summary.projectedCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Agendadas/confirmadas ainda não faturadas
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Main Finance Tabs */}
      <Tabs.Root defaultValue="entries" className="space-y-5">
        <Tabs.List className="inline-flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1">
          <Tabs.Trigger
            value="entries"
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
          >
            <Wallet className="h-4 w-4" />
            Lançamentos
            <Badge tone="neutral">{overview?.entries.length ?? 0}</Badge>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="packages"
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
          >
            <Package className="h-4 w-4" />
            Pacotes &amp; Mensalidades
            <Badge tone="sage">
              {overview?.packages.filter((p) => p.status === "ACTIVE").length ??
                0}
            </Badge>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="receita"
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Receita Saúde
            <Badge
              tone={
                receitaRows.length > 0 &&
                receitaLaunchedCount === receitaRows.length
                  ? "success"
                  : "warning"
              }
            >
              {receitaLaunchedCount}/{receitaRows.length}
            </Badge>
          </Tabs.Trigger>
        </Tabs.List>

        {/* TAB 1: Financial Entries */}
        <Tabs.Content value="entries">
          <Card>
            <CardBody className="pt-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por paciente ou descrição..."
                    className="pl-9"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "ALL", label: "Todos" },
                      { id: "PENDING", label: "Pendente" },
                      { id: "OVERDUE", label: "Em atraso" },
                      { id: "PAID", label: "Pago" },
                      { id: "WAIVED", label: "Isento" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        statusFilter === st.id
                          ? "bg-primary text-primary-foreground"
                          : "bg-surface-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Carregando lançamentos...
                </div>
              ) : filteredEntries.length === 0 ? (
                <div className="py-12 text-center space-y-2 border-t border-border/70">
                  <p className="font-serif text-lg font-semibold text-foreground">
                    Nenhum lançamento neste período
                  </p>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    Ao marcar sessões como <strong>Realizada</strong> ou{" "}
                    <strong>Falta cobrada</strong> na Agenda, as cobranças
                    aparecem aqui automaticamente — ou crie um pacote/cobrança
                    acima.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border border-t border-border/70">
                  {filteredEntries.map((entry) => {
                    const meta = FINANCIAL_STATUS_META[entry.displayStatus];
                    const isOpenPay = payingEntryId === entry.id;
                    const isBusy = busyId === entry.id;

                    return (
                      <div key={entry.id} className="py-4 space-y-3">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/pacientes/detalhe?id=${entry.patientId}`}
                                className="font-semibold text-foreground hover:text-primary"
                              >
                                {entry.patientSocialName || entry.patientName}
                              </Link>
                              <Badge tone={meta.tone}>{meta.label}</Badge>
                              <Badge tone="neutral">
                                {entry.sourceType === "SESSION"
                                  ? "Sessão"
                                  : entry.sourceType === "PACKAGE"
                                    ? "Pacote"
                                    : "Avulso"}
                              </Badge>
                              {entry.receitaSaudeLaunched ? (
                                <Badge tone="sage">Receita Saúde ✓</Badge>
                              ) : null}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {entry.description} · Venc.{" "}
                              {formatDateKeyBr(entry.dueDate)}
                              {entry.paidDate
                                ? ` · Pago em ${formatDateKeyBr(entry.paidDate)} (${
                                    entry.paymentMethod
                                      ? PAYMENT_METHOD_LABELS[entry.paymentMethod]
                                      : ""
                                  })`
                                : ""}
                              {entry.whatsappBillingSentAt &&
                              entry.status === "PENDING"
                                ? ` · Cobrança WhatsApp enviada em ${new Date(
                                    entry.whatsappBillingSentAt,
                                  ).toLocaleDateString("pt-BR")}`
                                : ""}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="font-mono text-base font-semibold text-foreground mr-1">
                              {formatCentsToBrl(entry.amountCents)}
                            </span>

                            {entry.status === "PENDING" ? (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setPayDate(todayDateKey);
                                    setPayMethod("PIX");
                                    setPayingEntryId((curr) =>
                                      curr === entry.id ? null : entry.id,
                                    );
                                  }}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Baixar pagamento
                                </Button>

                                <a
                                  href={buildBillingWhatsAppUrl(entry)}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={() =>
                                    void handleWhatsAppClick(entry.id)
                                  }
                                >
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    Cobrar Pix
                                    <ExternalLink className="h-3 w-3" />
                                  </Button>
                                </a>

                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleStatusChange(entry.id, "WAIVED")
                                  }
                                >
                                  Isentar
                                </Button>
                              </>
                            ) : entry.status === "PAID" ? (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handlePrintReceipt(entry.id)
                                  }
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                  Recibo (PDF)
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleStatusChange(entry.id, "PENDING")
                                  }
                                  title="Reabrir como pendente"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Estornar
                                </Button>
                              </>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleStatusChange(entry.id, "PENDING")
                                }
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reabrir
                              </Button>
                            )}
                          </div>
                        </div>

                        {/* Inline 1-Click Payment Confirmation Bar */}
                        {isOpenPay ? (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex flex-wrap items-end gap-3">
                            <div>
                              <label
                                htmlFor={`pay_date_${entry.id}`}
                                className="block text-[11px] font-semibold text-emerald-950 mb-1"
                              >
                                Data do recebimento
                              </label>
                              <Input
                                id={`pay_date_${entry.id}`}
                                type="date"
                                value={payDate}
                                onChange={(e) => setPayDate(e.target.value)}
                                className="h-9 text-xs bg-white"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor={`pay_method_${entry.id}`}
                                className="block text-[11px] font-semibold text-emerald-950 mb-1"
                              >
                                Forma de pagamento
                              </label>
                              <select
                                id={`pay_method_${entry.id}`}
                                value={payMethod}
                                onChange={(e) =>
                                  setPayMethod(e.target.value as PaymentMethod)
                                }
                                className="flex h-9 rounded-lg border border-border bg-white px-3 text-xs text-foreground"
                              >
                                {PAYMENT_METHODS.map((pm) => (
                                  <option key={pm} value={pm}>
                                    {PAYMENT_METHOD_LABELS[pm]}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-2 ml-auto">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setPayingEntryId(null)}
                              >
                                Cancelar
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => void handleConfirmPaid(entry.id)}
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                )}
                                Confirmar recebimento
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>
        </Tabs.Content>

        {/* TAB 2: Billing Packages & Monthly Plans */}
        <Tabs.Content value="packages">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-foreground">
                    Pacotes de Sessões e Mensalidades
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Sessões realizadas de pacientes com pacote ativo consomem
                    créditos automaticamente sem gerar cobrança duplicada.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setPackageModalOpen(true)}
                >
                  <PackagePlus className="h-4 w-4" />
                  Criar pacote
                </Button>
              </div>
            </CardHeader>

            <CardBody>
              {(overview?.packages ?? []).length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="font-serif text-lg font-semibold text-foreground">
                    Nenhum pacote ou mensalidade cadastrado
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Crie pacotes (ex: 4 sessões) ou mensalidades fixas para
                    facilitar o acompanhamento de créditos.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {(overview?.packages ?? []).map((pkg) => {
                    const pct =
                      pkg.totalSessions && pkg.totalSessions > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (pkg.usedSessions / pkg.totalSessions) * 100,
                            ),
                          )
                        : 0;
                    const isBusy = busyId === pkg.id;

                    return (
                      <div
                        key={pkg.id}
                        className="rounded-xl border border-border bg-surface p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                tone={
                                  pkg.status === "ACTIVE"
                                    ? "success"
                                    : pkg.status === "COMPLETED"
                                      ? "sage"
                                      : "neutral"
                                }
                              >
                                {pkg.status === "ACTIVE"
                                  ? "Ativo"
                                  : pkg.status === "COMPLETED"
                                    ? "Concluído"
                                    : "Arquivado"}
                              </Badge>
                              <Badge tone="neutral">
                                {PACKAGE_TYPE_LABELS[pkg.type]}
                              </Badge>
                            </div>
                            <h3 className="mt-1.5 font-semibold text-foreground">
                              {pkg.title}
                            </h3>
                            <Link
                              href={`/pacientes/detalhe?id=${pkg.patientId}`}
                              className="text-xs text-primary hover:underline"
                            >
                              {pkg.patientSocialName || pkg.patientName}
                            </Link>
                          </div>

                          <span className="font-mono text-sm font-semibold text-foreground">
                            {formatCentsToBrl(pkg.totalPriceCents)}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>Consumo de sessões</span>
                            <span className="font-medium text-foreground">
                              {pkg.totalSessions !== null
                                ? `${pkg.usedSessions} / ${pkg.totalSessions} sessões (${pkg.remainingSessions} restante(s))`
                                : `${pkg.usedSessions} sessão(ões) vinculada(s)`}
                            </span>
                          </div>
                          {pkg.totalSessions !== null ? (
                            <div className="h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          ) : null}
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                          <span>
                            Início: {formatDateKeyBr(pkg.startsOn)}
                            {pkg.referenceMonth
                              ? ` · Comp. ${pkg.referenceMonth}`
                              : ""}
                            {pkg.expiresOn
                              ? ` · Validade ${formatDateKeyBr(pkg.expiresOn)}`
                              : ""}
                          </span>
                          {pkg.status !== "ARCHIVED" ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isBusy}
                              onClick={() =>
                                void handlePackageStatus(pkg.id, "ARCHIVED")
                              }
                            >
                              <Archive className="h-3.5 w-3.5" />
                              Arquivar
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isBusy}
                              onClick={() =>
                                void handlePackageStatus(pkg.id, "ACTIVE")
                              }
                            >
                              Reativar
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>
        </Tabs.Content>

        {/* TAB 3: Receita Saúde Export & Checklist */}
        <Tabs.Content value="receita">
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-foreground">
                    Apoio ao Receita Saúde — {formatMonthLabelPtBr(monthKey)}
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground max-w-2xl">
                    Todos os recebimentos pagos neste mês (regime de caixa) com
                    CPF do pagador e CPF do beneficiário separados, prontos para
                    lançamento no aplicativo Receita Saúde (Carnê-Leão / PF).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={exportingCsv || receitaRows.length === 0}
                    onClick={handleCopyReceitaTsv}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedTsv ? "Copiado!" : "Copiar tabela"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={exportingCsv || receitaRows.length === 0}
                    onClick={handleExportReceitaCsv}
                  >
                    {exportingCsv ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    Exportar CSV
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardBody className="space-y-4">
              {receitaMissingCpfCount > 0 ? (
                <AlertBanner
                  tone="warning"
                  title={`${receitaMissingCpfCount} recebimento(s) sem CPF completo`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Clique no nome do paciente abaixo para preencher o CPF do
                    pagador/beneficiário na aba{" "}
                    <strong>Ficha Cadastral &amp; Receita Saúde</strong>.
                  </span>
                </AlertBanner>
              ) : null}

              {receitaRows.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  Nenhum pagamento confirmado em{" "}
                  {formatMonthLabelPtBr(monthKey)}.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-muted/70 text-muted-foreground uppercase tracking-wide">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Pagamento</th>
                        <th className="px-3 py-2.5 font-semibold">Valor</th>
                        <th className="px-3 py-2.5 font-semibold">
                          CPF Pagador
                        </th>
                        <th className="px-3 py-2.5 font-semibold">
                          CPF Beneficiário
                        </th>
                        <th className="px-3 py-2.5 font-semibold">
                          Paciente / Pagador
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-right">
                          Receita Saúde
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border bg-surface">
                      {receitaRows.map((row) => (
                        <tr
                          key={row.id}
                          className={
                            row.receitaSaudeLaunched
                              ? "bg-emerald-50/35"
                              : undefined
                          }
                        >
                          <td className="px-3 py-3 font-mono whitespace-nowrap">
                            {formatDateKeyBr(row.paidDate ?? row.dueDate)}
                          </td>
                          <td className="px-3 py-3 font-mono font-semibold whitespace-nowrap">
                            {formatCentsToBrl(row.amountCents)}
                          </td>
                          <td className="px-3 py-3 font-mono whitespace-nowrap">
                            {row.payerCpfFormatted ? (
                              row.payerCpfFormatted
                            ) : (
                              <span className="text-amber-700 font-sans">
                                Pendente
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 font-mono whitespace-nowrap">
                            {row.patientCpfFormatted ? (
                              row.patientCpfFormatted
                            ) : (
                              <span className="text-amber-700 font-sans">
                                Pendente
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <Link
                              href={`/pacientes/detalhe?id=${row.patientId}&tab=cadastro`}
                              className="font-medium text-foreground hover:text-primary"
                            >
                              {row.patientName}
                            </Link>
                            {!row.payerIsPatient ? (
                              <span className="block text-[11px] text-muted-foreground">
                                Pagador: {row.payerName}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-foreground">
                              <input
                                type="checkbox"
                                checked={row.receitaSaudeLaunched}
                                disabled={busyId === row.id}
                                onChange={(e) =>
                                  void handleToggleReceitaSaude(
                                    row.id,
                                    e.target.checked,
                                  )
                                }
                              />
                              {row.receitaSaudeLaunched
                                ? "Já lançado"
                                : "Marcar lançado"}
                            </label>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
        </Tabs.Content>
      </Tabs.Root>

      {/* Modals */}
      <NewPackageModal
        open={packageModalOpen}
        userId={userId}
        organizationId={organizationId}
        defaultMonthKey={monthKey}
        defaultDueDate={todayDateKey}
        patients={patients}
        onClose={() => setPackageModalOpen(false)}
        onCreated={async () => {
          setNotice(
            "Pacote/mensalidade criado e lançamento financeiro gerado com sucesso.",
          );
          await onReload();
        }}
      />

      <NewEntryModal
        open={entryModalOpen}
        userId={userId}
        organizationId={organizationId}
        defaultDueDate={todayDateKey}
        defaultPriceBrl={defaultPriceBrl}
        patients={patients}
        onClose={() => setEntryModalOpen(false)}
        onCreated={async () => {
          setNotice("Cobrança avulsa registrada com sucesso.");
          await onReload();
        }}
      />
    </div>
  );
}

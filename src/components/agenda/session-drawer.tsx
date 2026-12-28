"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  FileBadge2,
  FilePenLine,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  Printer,
  Repeat,
  UserRound,
  Video,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";
import { useDialogAccessibility } from "@/components/ui/use-dialog-a11y";
import { toSafeHttpsUrl } from "@/lib/security";
import { formatCentsToBrl } from "@/lib/validators";
import { buildWhatsAppUrl, renderWhatsAppTemplate } from "@/lib/whatsapp";
import {
  openAttendanceDeclarationPrintWindow,
  openReceiptPrintWindow,
} from "@/modules/finance/print-documents";
import {
  buildAttendanceDeclarationDocument,
  buildPaymentReceiptDocument,
  getFinancialEntryForSession,
  markFinancialEntryPaid,
  type BillingPackageView,
  type FinancialEntryView,
} from "@/modules/finance/service";
import { FINANCIAL_STATUS_META } from "@/modules/finance/validators";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
} from "@/modules/scheduling/date-utils";
import {
  buildIcsCalendar,
  downloadIcsFile,
  type IcsPrivacyMode,
} from "@/modules/scheduling/ics";
import {
  type AgendaSessionItem,
  cancelSession,
  changeSessionStatus,
  markWhatsAppReminderSent,
  rescheduleSession,
  updateSession,
} from "@/modules/scheduling/service";
import {
  rescheduleSessionSchema,
  SESSION_STATUS_META,
  type SessionStatus,
  updateSessionSchema,
} from "@/modules/scheduling/validators";

const QUICK_STATUS_OPTIONS: SessionStatus[] = [
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "NO_SHOW_CHARGED",
  "NO_SHOW_WAIVED",
];

export function SessionDrawer({
  userId,
  organizationId,
  organizationName = "Consultório",
  session,
  whatsappReminderTemplate,
  onClose,
  onMutated,
}: {
  userId: string;
  organizationId: string;
  organizationName?: string;
  session: AgendaSessionItem | null;
  whatsappReminderTemplate: string;
  onClose: () => void;
  onMutated: () => Promise<void>;
}) {
  const [panelMode, setPanelMode] = useState<
    "overview" | "reschedule" | "edit" | "cancel"
  >("overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editDuration, setEditDuration] = useState("50");
  const [editModality, setEditModality] = useState<"ONLINE" | "IN_PERSON">(
    "ONLINE",
  );
  const [editTelehealthUrl, setEditTelehealthUrl] = useState("");
  const [editPriceBrl, setEditPriceBrl] = useState("150,00");
  const [scope, setScope] = useState<"SINGLE" | "THIS_AND_FOLLOWING">("SINGLE");
  const [sessionEntry, setSessionEntry] = useState<FinancialEntryView | null>(
    null,
  );
  const [coveredPkg, setCoveredPkg] = useState<BillingPackageView | null>(null);
  const [docBusy, setDocBusy] = useState(false);

  const sessionId = session?.id ?? null;
  const dialogRef = useDialogAccessibility({
    open: Boolean(session),
    onClose,
  });

  const refreshBillingState = useCallback(async () => {
    if (!sessionId) {
      setSessionEntry(null);
      setCoveredPkg(null);
      return;
    }
    const info = await getFinancialEntryForSession(organizationId, sessionId);
    setSessionEntry(info.entry);
    setCoveredPkg(info.coveredByPackage);
  }, [organizationId, sessionId]);

  useEffect(() => {
    void refreshBillingState();
  }, [refreshBillingState, session?.status]);

  if (!session) return null;

  const displayName = session.patientSocialName || session.patientName;
  const statusMeta = SESSION_STATUS_META[session.status];
  const [year, month, day] = session.dateKey.split("-");
  const formattedDateBr = `${day}/${month}/${year}`;

  const reminderMessage = renderWhatsAppTemplate(whatsappReminderTemplate, {
    paciente: displayName.split(" ")[0],
    data: formattedDateBr,
    hora: session.startTime,
    link: session.telehealthUrl ?? "",
  });
  const whatsappUrl = buildWhatsAppUrl(
    session.patientPhoneWhatsapp ?? "",
    reminderMessage,
  );

  function openEditMode() {
    if (!session) return;
    setEditDate(session.dateKey);
    setEditTime(session.startTime);
    setEditDuration(String(session.durationMin));
    setEditModality(session.modality);
    setEditTelehealthUrl(session.telehealthUrl ?? "");
    setEditPriceBrl((session.priceCents / 100).toFixed(2).replace(".", ","));
    setScope("SINGLE");
    setError(null);
    setNotice(null);
    setPanelMode("edit");
  }

  function openRescheduleMode() {
    if (!session) return;
    setEditDate(session.dateKey);
    setEditTime(session.startTime);
    setEditDuration(String(session.durationMin));
    setEditModality(session.modality);
    setEditTelehealthUrl(session.telehealthUrl ?? "");
    setError(null);
    setNotice(null);
    setPanelMode("reschedule");
  }

  async function handleStatusChange(nextStatus: SessionStatus) {
    if (!session) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await changeSessionStatus({ userId, organizationId }, session.id, nextStatus);
      setNotice(`Status atualizado para "${SESSION_STATUS_META[nextStatus].label}".`);
      await onMutated();
      await refreshBillingState();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível alterar o status.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleWhatsAppClick() {
    if (!session) return;
    await markWhatsAppReminderSent({ userId, organizationId }, session.id).catch(
      () => {},
    );
    await onMutated();
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    setError(null);

    const parsed = updateSessionSchema.safeParse({
      date: editDate,
      startTime: editTime,
      durationMin: Number(editDuration),
      modality: editModality,
      telehealthUrl: editTelehealthUrl,
      priceBrl: editPriceBrl,
      scope,
    });
    if (!parsed.success) {
      setError("Verifique os dados informados.");
      return;
    }

    setBusy(true);
    try {
      const res = await updateSession(
        { userId, organizationId },
        session.id,
        parsed.data,
      );
      setNotice(
        res.updatedCount > 1
          ? `${res.updatedCount} sessões da série atualizadas.`
          : "Sessão atualizada.",
      );
      setPanelMode("overview");
      await onMutated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível atualizar.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRescheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    setError(null);

    const parsed = rescheduleSessionSchema.safeParse({
      newDate: editDate,
      newStartTime: editTime,
      durationMin: Number(editDuration),
      modality: editModality,
      telehealthUrl: editTelehealthUrl,
    });
    if (!parsed.success) {
      setError("Informe uma nova data e horário válidos.");
      return;
    }

    setBusy(true);
    try {
      await rescheduleSession({ userId, organizationId }, session.id, parsed.data);
      await onMutated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível remarcar.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelSubmit() {
    if (!session) return;
    setError(null);
    setBusy(true);
    try {
      await cancelSession({ userId, organizationId }, session.id, scope);
      await onMutated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível cancelar.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickMarkPaid() {
    if (!sessionEntry) return;
    setError(null);
    setNotice(null);
    setDocBusy(true);
    try {
      const todayKey = formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE);
      await markFinancialEntryPaid(
        { userId, organizationId },
        sessionEntry.id,
        { paidDate: todayKey, paymentMethod: "PIX" },
      );
      setNotice("Pagamento registrado como pago via Pix.");
      await refreshBillingState();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao registrar pagamento.",
      );
    } finally {
      setDocBusy(false);
    }
  }

  async function handleGenerateDeclaration() {
    if (!session) return;
    setError(null);
    setDocBusy(true);
    try {
      const doc = await buildAttendanceDeclarationDocument(
        { userId, organizationId },
        session.id,
      );
      const opened = openAttendanceDeclarationPrintWindow(doc);
      if (!opened) {
        setError(
          "Pop-up bloqueado pelo navegador. Libere pop-ups para imprimir a declaração.",
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar a declaração.",
      );
    } finally {
      setDocBusy(false);
    }
  }

  async function handleGenerateReceipt() {
    if (!sessionEntry) return;
    setError(null);
    setDocBusy(true);
    try {
      const doc = await buildPaymentReceiptDocument(
        { userId, organizationId },
        sessionEntry.id,
      );
      const opened = openReceiptPrintWindow(doc);
      if (!opened) {
        setError(
          "Pop-up bloqueado pelo navegador. Libere pop-ups para imprimir o recibo.",
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível gerar o recibo.",
      );
    } finally {
      setDocBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="flex max-h-[92dvh] sm:max-h-dvh sm:h-dvh w-full sm:max-w-md flex-col rounded-t-3xl sm:rounded-none border-t sm:border-t-0 sm:border-l border-border bg-surface shadow-[var(--shadow-elevated)] overflow-hidden focus:outline-none"
      >
        {/* Mobile bottom-sheet drag indicator */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-editorial-atmosphere">
          <span
            aria-hidden="true"
            className="h-1 w-10 rounded-full bg-border-strong"
          />
        </div>
        <div className="flex items-start justify-between gap-3 border-b border-border bg-editorial-atmosphere px-5 py-3.5 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
              {session.recurrenceFrequency ? (
                <Badge tone="sage">
                  <Repeat className="h-3 w-3" />
                  {session.recurrenceFrequency === "WEEKLY"
                    ? "Semanal"
                    : "Quinzenal"}
                </Badge>
              ) : null}
            </div>
            <h2
              id="session-drawer-title"
              className="font-serif text-xl font-semibold text-foreground truncate"
            >
              {displayName}
            </h2>
            <p className="font-mono text-xs text-muted-foreground mt-0.5 tabular-nums">
              {formattedDateBr} · {session.startTime}–{session.endTime} (
              {session.durationMin} min) · {formatCentsToBrl(session.priceCents)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes da sessão"
            className="rounded-xl p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5">
          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
          {notice ? (
            <AlertBanner tone="success">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                {notice}
              </span>
            </AlertBanner>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5">
            {(() => {
              const safeTelehealthUrl =
                session.modality === "ONLINE"
                  ? toSafeHttpsUrl(session.telehealthUrl)
                  : null;
              return safeTelehealthUrl ? (
                <a
                  href={safeTelehealthUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="col-span-2"
                >
                  <Button type="button" className="w-full">
                    <Video className="h-4 w-4" />
                    Abrir sala de teleconsulta
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </a>
              ) : (
                <div className="col-span-2 flex items-center gap-2 rounded-xl border border-border bg-surface-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
                  {session.modality === "ONLINE" ? (
                    <>
                      <Video className="h-4 w-4 text-primary" />
                      Sessão online (adicione um link https:// em Editar)
                    </>
                  ) : (
                    <>
                      <MapPin className="h-4 w-4 text-primary" />
                      Atendimento presencial
                    </>
                  )}
                </div>
              );
            })()}

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              onClick={handleWhatsAppClick}
            >
              <Button type="button" variant="outline" size="sm" className="w-full">
                <MessageCircle className="h-4 w-4" />
                Lembrete WhatsApp
              </Button>
            </a>

            <Link
              href={`/pacientes/detalhe?id=${session.patientId}&sessionId=${session.id}&tab=prontuario`}
            >
              <Button type="button" variant="outline" size="sm" className="w-full">
                <FilePenLine className="h-4 w-4" />
                Escrever evolução
              </Button>
            </Link>

            <Link
              href={`/pacientes/detalhe?id=${session.patientId}`}
              className="col-span-2"
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-start"
              >
                <UserRound className="h-4 w-4" />
                Abrir ficha completa de {displayName.split(" ")[0]}
              </Button>
            </Link>

            <div className="col-span-2 rounded-xl border border-border/80 bg-surface-muted/35 p-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <CalendarPlus className="h-3.5 w-3.5 text-primary" />
                Google / Apple Calendar (.ics):
              </span>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { mode: "initials", label: "Iniciais (CFP)" },
                    { mode: "full_name", label: "Nome" },
                  ] as const satisfies ReadonlyArray<{
                    mode: IcsPrivacyMode;
                    label: string;
                  }>
                ).map((opt) => (
                  <Button
                    key={opt.mode}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const ics = buildIcsCalendar([session], {
                        organizationName,
                        privacyMode: opt.mode,
                      });
                      downloadIcsFile(
                        `mentalisty-sessao-${session.dateKey}.ics`,
                        ics,
                      );
                      setNotice(
                        opt.mode === "initials"
                          ? "Evento .ics baixado com iniciais (sigilo CFP)."
                          : "Evento .ics baixado com nome do paciente.",
                      );
                    }}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {session.whatsappReminderSentAt ? (
            <p className="text-xs text-emerald-900 dark:text-emerald-100 bg-emerald-50/80 dark:bg-emerald-950/45 border border-emerald-200/80 dark:border-emerald-800/60 rounded-xl px-3.5 py-2.5">
              Lembrete WhatsApp aberto em{" "}
              {new Date(session.whatsappReminderSentAt).toLocaleString("pt-BR", {
                dateStyle: "short",
                timeStyle: "short",
              })}
              .
            </p>
          ) : null}

          {panelMode === "overview" ? (
            <>
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Status clínico da sessão
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_STATUS_OPTIONS.map((st) => {
                    const meta = SESSION_STATUS_META[st];
                    const active = session.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange(st)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? "border-primary bg-accent text-accent-foreground"
                            : "border-border bg-surface text-foreground hover:bg-surface-muted"
                        }`}
                      >
                        <span className="block">{meta.label}</span>
                        {meta.chargeable ? (
                          <span className="block text-[10px] text-muted-foreground mt-0.5">
                            Gera cobrança
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Finance & Official Documents Quick Box */}
              <div className="space-y-2.5 border-t border-border pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Financeiro &amp; Documentos (PDF)
                </p>

                {coveredPkg ? (
                  <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-950 dark:text-emerald-100 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Package className="h-4 w-4 text-primary shrink-0" />
                      Coberta por pacote: {coveredPkg.title}
                    </span>
                    <Link
                      href="/financeiro"
                      className="font-semibold text-primary hover:underline shrink-0"
                    >
                      Ver
                    </Link>
                  </div>
                ) : sessionEntry ? (
                  <div className="rounded-xl border border-border bg-surface-muted/45 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-foreground tabular-nums">
                        <Wallet className="h-4 w-4 text-primary" />
                        {formatCentsToBrl(sessionEntry.amountCents)}
                      </span>
                      <Badge
                        tone={
                          FINANCIAL_STATUS_META[sessionEntry.displayStatus].tone
                        }
                      >
                        {
                          FINANCIAL_STATUS_META[sessionEntry.displayStatus]
                            .label
                        }
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sessionEntry.status === "PENDING" ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={docBusy}
                          onClick={handleQuickMarkPaid}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Marcar paga (Pix)
                        </Button>
                      ) : sessionEntry.status === "PAID" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={docBusy}
                          onClick={handleGenerateReceipt}
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Recibo (PDF)
                        </Button>
                      ) : null}
                      <Link href="/financeiro">
                        <Button type="button" variant="ghost" size="sm">
                          Abrir Financeiro
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Ao marcar como <strong>Realizada</strong> ou{" "}
                    <strong>Falta cobrada</strong>, a cobrança é sincronizada
                    automaticamente no Financeiro.
                  </p>
                )}

                {session.status === "COMPLETED" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={docBusy}
                    onClick={handleGenerateDeclaration}
                    className="w-full"
                  >
                    <FileBadge2 className="h-4 w-4" />
                    Declaração de Comparecimento (PDF · CFP)
                  </Button>
                ) : null}
              </div>

              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Gerenciar agendamento
                </p>
                <div className="flex flex-wrap gap-2">
                  {session.status !== "COMPLETED" &&
                  session.status !== "RESCHEDULED" ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={openRescheduleMode}
                    >
                      <CalendarClock className="h-4 w-4" />
                      Remarcar
                    </Button>
                  ) : null}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={openEditMode}
                  >
                    <Pencil className="h-4 w-4" />
                    Editar
                  </Button>

                  {session.status !== "CANCELED" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-danger hover:text-danger"
                      onClick={() => {
                        setScope("SINGLE");
                        setError(null);
                        setPanelMode("cancel");
                      }}
                    >
                      <XCircle className="h-4 w-4" />
                      Cancelar sessão
                    </Button>
                  ) : null}
                </div>
              </div>
            </>
          ) : null}

          {panelMode === "reschedule" ? (
            <form
              onSubmit={handleRescheduleSubmit}
              className="space-y-3 rounded-xl border border-border bg-surface-muted/40 p-4"
            >
              <p className="text-sm font-semibold text-foreground">
                Remarcar sessão (preserva histórico)
              </p>
              <p className="text-xs text-muted-foreground">
                A sessão atual ficará marcada como <strong>Remarcada</strong> e
                uma nova sessão será criada na data escolhida.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <FieldLabel htmlFor="rs_date">Nova data *</FieldLabel>
                  <Input
                    id="rs_date"
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="rs_time">Novo horário *</FieldLabel>
                  <Input
                    id="rs_time"
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPanelMode("overview")}
                >
                  Voltar
                </Button>
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Confirmar remarcação
                </Button>
              </div>
            </form>
          ) : null}

          {panelMode === "edit" ? (
            <form
              onSubmit={handleSaveEdit}
              className="space-y-3 rounded-xl border border-border bg-surface-muted/40 p-4"
            >
              <p className="text-sm font-semibold text-foreground">
                Editar agendamento
              </p>

              {session.recurrenceRuleId ? (
                <div className="space-y-1.5 rounded-lg border border-border bg-surface p-3 text-xs">
                  <p className="font-medium text-foreground">
                    Aplicar alteração em:
                  </p>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="editScope"
                      checked={scope === "SINGLE"}
                      onChange={() => setScope("SINGLE")}
                    />
                    Apenas esta sessão
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="editScope"
                      checked={scope === "THIS_AND_FOLLOWING"}
                      onChange={() => setScope("THIS_AND_FOLLOWING")}
                    />
                    Esta e as próximas sessões da série
                  </label>
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <FieldLabel htmlFor="ed_date">Data *</FieldLabel>
                  <Input
                    id="ed_date"
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="ed_time">Horário *</FieldLabel>
                  <Input
                    id="ed_time"
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="ed_duration">Duração (min)</FieldLabel>
                  <Input
                    id="ed_duration"
                    type="number"
                    min={15}
                    max={240}
                    required
                    value={editDuration}
                    onChange={(e) => setEditDuration(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="ed_price">Valor (R$)</FieldLabel>
                  <Input
                    id="ed_price"
                    required
                    value={editPriceBrl}
                    onChange={(e) => setEditPriceBrl(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="ed_modality">Modalidade</FieldLabel>
                <select
                  id="ed_modality"
                  value={editModality}
                  onChange={(e) =>
                    setEditModality(e.target.value as "ONLINE" | "IN_PERSON")
                  }
                  className="flex h-10 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground"
                >
                  <option value="ONLINE">Online</option>
                  <option value="IN_PERSON">Presencial</option>
                </select>
              </div>

              {editModality === "ONLINE" ? (
                <div>
                  <FieldLabel htmlFor="ed_url">Link de teleconsulta</FieldLabel>
                  <Input
                    id="ed_url"
                    type="url"
                    value={editTelehealthUrl}
                    onChange={(e) => setEditTelehealthUrl(e.target.value)}
                    placeholder="https://meet.google.com/..."
                  />
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPanelMode("overview")}
                >
                  Voltar
                </Button>
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Salvar alterações
                </Button>
              </div>
            </form>
          ) : null}

          {panelMode === "cancel" ? (
            <div className="space-y-3 rounded-2xl border border-red-200 dark:border-red-800/60 bg-red-50/60 dark:bg-red-950/35 p-4">
              <p className="text-sm font-semibold text-red-950 dark:text-red-100">
                Confirmar cancelamento
              </p>
              {session.recurrenceRuleId ? (
                <div className="space-y-1.5 rounded-xl border border-red-200/70 dark:border-red-800/50 bg-surface p-3 text-xs text-foreground">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="cancelScope"
                      checked={scope === "SINGLE"}
                      onChange={() => setScope("SINGLE")}
                    />
                    Cancelar apenas esta sessão ({formattedDateBr})
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="cancelScope"
                      checked={scope === "THIS_AND_FOLLOWING"}
                      onChange={() => setScope("THIS_AND_FOLLOWING")}
                    />
                    Cancelar esta e todas as próximas da série
                  </label>
                </div>
              ) : (
                <p className="text-xs text-red-900 dark:text-red-200">
                  A sessão ficará registrada como cancelada e não gerará cobrança.
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPanelMode("overview")}
                >
                  Voltar
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={busy}
                  onClick={handleCancelSubmit}
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Confirmar cancelamento
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

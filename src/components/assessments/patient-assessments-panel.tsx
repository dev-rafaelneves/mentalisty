"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Input,
} from "@/components/ui/primitives";
import { LongitudinalScaleChart } from "@/components/assessments/longitudinal-chart";
import type {
  ClinicalAssessmentDoc,
  ClinicalScaleCode,
} from "@/lib/firebase/types";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import {
  CLINICAL_SCALE_CODES,
  CLINICAL_SCALES_CATALOG,
  ETHICAL_SCREENING_DISCLAIMER,
} from "@/modules/assessments/catalog";
import {
  createInSessionAssessment,
  createPublicAssessmentLink,
} from "@/modules/assessments/service";
import { formatDateKeyBr } from "@/modules/finance/validators";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
} from "@/modules/scheduling/date-utils";

function buildAssessmentShareUrl(rawToken: string): string {
  const baseUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "https://mentalisty.web.app";
  return `${baseUrl}/escala?token=${encodeURIComponent(rawToken)}`;
}

export function PatientAssessmentsPanel({
  userId,
  organizationId,
  patientId,
  patientDisplayName,
  phoneWhatsapp,
  assessments,
  onReload,
}: {
  userId: string;
  organizationId: string;
  patientId: string;
  patientDisplayName: string;
  phoneWhatsapp: string | null;
  assessments: ClinicalAssessmentDoc[];
  onReload: () => Promise<void>;
}) {
  const { workspace } = useAuth();
  const emailVerified = workspace?.user.emailVerified ?? false;
  const todayKey = useMemo(
    () => formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE),
    [],
  );

  const [selectedScale, setSelectedScale] = useState<ClinicalScaleCode>("PHQ9");
  const [applyingScale, setApplyingScale] = useState<ClinicalScaleCode | null>(
    null,
  );
  const [appliedDate, setAppliedDate] = useState(todayKey);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeDef = CLINICAL_SCALES_CATALOG[selectedScale];

  const latestRiskAlert = useMemo(
    () =>
      assessments.find(
        (a) =>
          a.scaleCode === "PHQ9" &&
          a.status === "COMPLETED" &&
          a.riskAlertTriggered,
      ) ?? null,
    [assessments],
  );

  const scaleAssessments = useMemo(
    () => assessments.filter((a) => a.scaleCode === selectedScale),
    [assessments, selectedScale],
  );

  function startInSession(code: ClinicalScaleCode) {
    setError(null);
    setNotice(null);
    setSelectedScale(code);
    setAppliedDate(todayKey);
    setAnswers({});
    setApplyingScale(code);
  }

  async function handleSaveInSession(e: React.FormEvent) {
    e.preventDefault();
    if (!applyingScale) return;
    setError(null);
    setNotice(null);

    const def = CLINICAL_SCALES_CATALOG[applyingScale];
    const missing = def.questions.find(
      (q) => typeof answers[q.id] !== "number",
    );
    if (missing) {
      setError(`Responda o item ${missing.number} antes de salvar.`);
      return;
    }

    setSaving(true);
    try {
      const saved = await createInSessionAssessment(
        { userId, organizationId },
        {
          patientId,
          scaleCode: applyingScale,
          appliedDate,
          answers,
        },
      );
      setApplyingScale(null);
      setAnswers({});
      setNotice(
        `${def.shortName} registrado (${saved.totalScore}/${saved.maxScore} · ${saved.severityLabel}).`,
      );
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível salvar a escala.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateLink() {
    if (!emailVerified) {
      setError(
        "Confirme seu e-mail profissional antes de enviar links públicos de escalas clínicas para pacientes.",
      );
      return;
    }
    setError(null);
    setNotice(null);
    setGeneratingLink(true);
    try {
      await createPublicAssessmentLink(
        { userId, organizationId },
        {
          patientId,
          scaleCode: selectedScale,
          expiresInDays: 7,
        },
      );
      setNotice(
        `Link seguro da escala ${activeDef.shortName} gerado! Envie ao paciente pelo WhatsApp ou copie abaixo.`,
      );
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar o link da escala.",
      );
    } finally {
      setGeneratingLink(false);
    }
  }

  async function handleCopyUrl(id: string, url: string) {
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      setError("Não foi possível copiar automaticamente.");
    }
  }

  return (
    <div className="space-y-5">
      {latestRiskAlert && latestRiskAlert.riskAlertNote ? (
        <AlertBanner
          tone="danger"
          title={`Alerta ético PHQ-9 (${formatDateKeyBr(latestRiskAlert.appliedDate)})`}
        >
          <span className="inline-flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{latestRiskAlert.riskAlertNote}</span>
          </span>
        </AlertBanner>
      ) : null}

      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {notice ? (
        <AlertBanner tone="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
        </AlertBanner>
      ) : null}

      {/* Scale Selector & Action Header */}
      <Card className="overflow-hidden">
        <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary inline-flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5" />
                Rastreio &amp; Acompanhamento Longitudinal
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground mt-0.5">
                Escalas Clínicas (PHQ-9, GAD-7, DASS-21)
              </h2>
              <p className="mt-1 text-xs text-muted-foreground max-w-2xl">
                Aplique em sessão ou envie um link público de uso único para o
                paciente responder no celular, acompanhando a curva de evolução
                ao longo do processo terapêutico.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={generatingLink || !emailVerified}
                title={
                  !emailVerified
                    ? "Confirme seu e-mail profissional para gerar links públicos"
                    : undefined
                }
                onClick={handleGenerateLink}
              >
                {generatingLink ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Link2 className="h-4 w-4" />
                )}
                Link {activeDef.shortName} para paciente
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => startInSession(selectedScale)}
              >
                <Plus className="h-4 w-4" />
                Aplicar {activeDef.shortName} em sessão
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardBody className="pt-5 space-y-5">
          {/* Scale Switcher Pills */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {CLINICAL_SCALE_CODES.map((code) => {
              const def = CLINICAL_SCALES_CATALOG[code];
              const completedCount = assessments.filter(
                (a) => a.scaleCode === code && a.status === "COMPLETED",
              ).length;
              const isSelected = selectedScale === code;

              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedScale(code)}
                  className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer space-y-1 ${
                    isSelected
                      ? "border-primary bg-accent/55 ring-1 ring-primary/25 shadow-2xs"
                      : "border-border bg-surface hover:bg-surface-muted/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-base font-semibold text-foreground">
                      {def.shortName}
                    </span>
                    <Badge tone={completedCount > 0 ? "sage" : "neutral"}>
                      {completedCount}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    {def.subtitle}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Longitudinal Chart for Selected Scale */}
          <LongitudinalScaleChart
            scaleCode={selectedScale}
            assessments={assessments}
          />

          {/* In-Session Guided Questionnaire */}
          {applyingScale ? (
            <form
              onSubmit={handleSaveInSession}
              className="rounded-2xl border border-primary/30 bg-surface-muted/30 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                <div>
                  <Badge tone="sage">Aplicação em sessão</Badge>
                  <h3 className="mt-1 font-serif text-lg font-semibold text-foreground">
                    {CLINICAL_SCALES_CATALOG[applyingScale].name}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {CLINICAL_SCALES_CATALOG[applyingScale].instruction}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setApplyingScale(null)}
                  aria-label="Cancelar aplicação"
                  className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="max-w-xs">
                <label
                  htmlFor="assessment-date"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Data da aplicação
                </label>
                <Input
                  id="assessment-date"
                  type="date"
                  value={appliedDate}
                  onChange={(e) => setAppliedDate(e.target.value)}
                  className="font-mono"
                />
              </div>

              <div className="divide-y divide-border/70">
                {CLINICAL_SCALES_CATALOG[applyingScale].questions.map((q) => {
                  const selected = answers[q.id];
                  return (
                    <div key={q.id} className="py-3.5 space-y-2">
                      <p className="text-xs sm:text-sm font-medium text-foreground">
                        <span className="font-mono text-primary mr-1.5">
                          {String(q.number).padStart(2, "0")}.
                        </span>
                        {q.text}
                        {q.isRiskItem ? (
                          <Badge tone="danger" className="ml-2">
                            Item de risco
                          </Badge>
                        ) : null}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {CLINICAL_SCALES_CATALOG[applyingScale].options.map(
                          (opt) => {
                            const active = selected === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: opt.value,
                                  }))
                                }
                                className={`rounded-xl border px-3 py-1.5 text-xs transition-all cursor-pointer ${
                                  active
                                    ? "border-primary bg-primary text-primary-foreground font-semibold"
                                    : "border-border bg-surface text-foreground hover:bg-surface-muted"
                                }`}
                              >
                                <span className="font-mono mr-1">
                                  {opt.value}
                                </span>
                                · {opt.label}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setApplyingScale(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  Salvar pontuação no prontuário
                </Button>
              </div>
            </form>
          ) : null}

          {/* Chronological List for Selected Scale */}
          {scaleAssessments.length === 0 ? (
            <div className="py-10 text-center space-y-2 border-t border-border/70">
              <p className="font-serif text-base font-semibold text-foreground">
                Nenhuma aplicação de {activeDef.shortName} registrada ainda
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Aplique em sessão ou gere um link público acima para iniciar o
                acompanhamento longitudinal.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/80 border-t border-border/70">
              {scaleAssessments.map((item) => {
                const isPending = item.status === "PENDING_PATIENT";
                const shareUrl =
                  isPending && item.publicToken
                    ? buildAssessmentShareUrl(item.publicToken)
                    : null;
                const whatsappUrl = shareUrl
                  ? buildWhatsAppUrl(
                      phoneWhatsapp ?? "",
                      `Olá ${patientDisplayName}! Antes da nossa próxima sessão, peço que responda este breve questionário de acompanhamento (${activeDef.shortName}) no link seguro: ${shareUrl}`,
                    )
                  : null;
                const isExpanded = expandedId === item.id;

                return (
                  <div key={item.id} className="py-4 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-foreground">
                            {formatDateKeyBr(item.appliedDate)}
                          </span>
                          <Badge tone="neutral">
                            {item.source === "PATIENT_LINK"
                              ? "Link do paciente"
                              : "Em sessão"}
                          </Badge>
                          {isPending ? (
                            <Badge tone="warning">Aguardando resposta</Badge>
                          ) : (
                            <Badge tone={item.severityTone ?? "neutral"}>
                              {item.severityLabel}
                            </Badge>
                          )}
                          {item.riskAlertTriggered ? (
                            <Badge tone="danger">
                              <AlertTriangle className="h-3 w-3" />
                              Item 9 &gt; 0
                            </Badge>
                          ) : null}
                        </div>

                        {!isPending && item.subscales.length > 0 ? (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {item.subscales.map((sub) => (
                              <span
                                key={sub.key}
                                className="rounded-lg border border-border bg-surface-muted/50 px-2.5 py-1 text-[11px] text-foreground"
                              >
                                <strong>{sub.label}:</strong>{" "}
                                <span className="font-mono font-semibold">
                                  {sub.score}
                                </span>{" "}
                                ({sub.severityLabel})
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {!isPending && item.totalScore !== null ? (
                          <span className="font-mono text-lg font-semibold text-foreground tabular-nums">
                            {item.totalScore}
                            <span className="text-xs font-normal text-muted-foreground">
                              /{item.maxScore}
                            </span>
                          </span>
                        ) : null}

                        {!isPending && item.answers ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setExpandedId((curr) =>
                                curr === item.id ? null : item.id,
                              )
                            }
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" />
                                Ocultar itens
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" />
                                Ver respostas
                              </>
                            )}
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {shareUrl ? (
                      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/45 dark:border-emerald-900/60 dark:bg-emerald-950/30 p-3 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          readOnly
                          value={shareUrl}
                          onFocus={(e) => e.currentTarget.select()}
                          aria-label="Link público de escala clínica"
                          className="flex-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-mono text-foreground"
                        />
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleCopyUrl(item.id, shareUrl)}
                          >
                            {copiedId === item.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedId === item.id ? "Copiado!" : "Copiar"}
                          </Button>
                          <a href={shareUrl} target="_blank" rel="noreferrer">
                            <Button type="button" variant="outline" size="sm">
                              <ExternalLink className="h-3.5 w-3.5" />
                              Abrir
                            </Button>
                          </a>
                          {whatsappUrl ? (
                            <a
                              href={whatsappUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <Button type="button" size="sm">
                                <MessageCircle className="h-3.5 w-3.5" />
                                WhatsApp
                              </Button>
                            </a>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {isExpanded && item.answers ? (
                      <div className="rounded-2xl border border-border bg-surface-muted/35 p-4 space-y-2 text-xs">
                        {CLINICAL_SCALES_CATALOG[item.scaleCode].questions.map(
                          (q) => {
                            const val = item.answers?.[q.id] ?? 0;
                            const optLabel =
                              CLINICAL_SCALES_CATALOG[
                                item.scaleCode
                              ].options.find((o) => o.value === val)?.label ??
                              String(val);
                            return (
                              <div
                                key={q.id}
                                className={`flex items-start justify-between gap-3 py-1 border-b border-border/50 last:border-0 ${
                                  q.isRiskItem && val > 0
                                    ? "text-red-700 dark:text-red-300 font-semibold"
                                    : "text-foreground"
                                }`}
                              >
                                <span>
                                  <span className="font-mono text-muted-foreground mr-1.5">
                                    {String(q.number).padStart(2, "0")}.
                                  </span>
                                  {q.text}
                                </span>
                                <span className="font-mono whitespace-nowrap shrink-0">
                                  {val} ({optLabel})
                                </span>
                              </div>
                            );
                          },
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          {/* Constant Ethical Notice */}
          <div className="rounded-2xl border border-border bg-surface-muted/40 px-4 py-3 text-xs text-muted-foreground flex items-start gap-2.5 leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <span>{ETHICAL_SCREENING_DISCLAIMER}</span>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

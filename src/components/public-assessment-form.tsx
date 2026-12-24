"use client";

import { useState } from "react";
import {
  CheckCircle2,
  HeartHandshake,
  Loader2,
  PhoneCall,
  Send,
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
import type { ClinicalScaleCode } from "@/lib/firebase/types";
import { CLINICAL_SCALES_CATALOG } from "@/modules/assessments/catalog";
import { submitPublicAssessment } from "@/modules/assessments/service";

export function PublicAssessmentForm({
  token,
  scaleCode,
  organizationName,
  psychologistName,
  psychologistCrp,
  patientFirstName,
}: {
  token: string;
  scaleCode: ClinicalScaleCode;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string | null;
  patientFirstName: string;
}) {
  const def = CLINICAL_SCALES_CATALOG[scaleCode];
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedState, setSubmittedState] = useState<{
    showSupportBanner: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answeredCount = def.questions.filter(
    (q) => typeof answers[q.id] === "number",
  ).length;
  const totalCount = def.questions.length;
  const progressPct = Math.round((answeredCount / totalCount) * 100);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const missing = def.questions.find(
      (q) => typeof answers[q.id] !== "number",
    );
    if (missing) {
      setError(
        `Por favor, responda o item ${missing.number} antes de enviar o questionário.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPublicAssessment(token, answers);
      setSubmittedState({ showSupportBanner: res.showSupportBanner });
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível enviar suas respostas. Tente novamente.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedState) {
    return (
      <div className="space-y-4">
        <Card className="overflow-hidden">
          <CardBody className="bg-editorial-atmosphere py-12 px-6 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-foreground">
              Obrigado, {patientFirstName}! Respostas enviadas com segurança.
            </h2>
            <p className="mx-auto max-w-md text-sm text-muted-foreground leading-relaxed">
              Suas respostas de acompanhamento foram encaminhadas
              exclusivamente para{" "}
              <strong className="text-foreground">{psychologistName}</strong>
              {psychologistCrp ? (
                <>
                  {" "}
                  <span className="font-mono text-xs">
                    (CRP {psychologistCrp})
                  </span>
                </>
              ) : null}{" "}
              em <strong className="text-foreground">{organizationName}</strong>{" "}
              e serão conversadas com você em sessão. Por segurança, este link
              de uso único foi encerrado.
            </p>
          </CardBody>
        </Card>

        {submittedState.showSupportBanner ? (
          <Card className="border-terracotta/40 bg-terracotta-soft/45">
            <CardBody className="py-5 px-5 flex items-start gap-3.5 text-left">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                <HeartHandshake className="h-5 w-5" />
              </div>
              <div className="space-y-1.5 text-xs sm:text-sm leading-relaxed text-foreground">
                <p className="font-semibold">
                  Você não precisa passar por momentos difíceis sozinho(a).
                </p>
                <p className="text-muted-foreground">
                  Se estiver sentindo sofrimento intenso ou pensamentos de se
                  machucar agora, entre em contato com seu psicólogo ou procure
                  apoio imediato e gratuito pelo{" "}
                  <strong className="text-foreground inline-flex items-center gap-1">
                    <PhoneCall className="h-3.5 w-3.5 text-primary" />
                    CVV — Ligue 188
                  </strong>{" "}
                  (atendimento 24h, sigiloso e gratuito em todo o Brasil) ou
                  procure o serviço de urgência mais próximo.
                </p>
              </div>
            </CardBody>
          </Card>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Progress Bar */}
      <div className="rounded-2xl border border-border bg-surface p-4 shadow-2xs space-y-2.5 sticky top-3 z-20 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-foreground">
            {def.shortName} · {def.referencePeriod}
          </span>
          <span className="font-mono text-muted-foreground tabular-nums">
            {answeredCount}/{totalCount} respondidas ({progressPct}%)
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

      <Card className="overflow-hidden">
        <CardHeader className="bg-surface-muted/45 border-b border-border/70">
          <p className="text-xs sm:text-sm text-foreground leading-relaxed font-medium">
            {def.instruction}
          </p>
        </CardHeader>

        <CardBody className="pt-5 divide-y divide-border/80">
          {def.questions.map((q) => {
            const selected = answers[q.id];
            return (
              <fieldset
                key={q.id}
                className="py-5 first:pt-0 last:pb-0 space-y-3"
              >
                <legend className="text-sm font-medium text-foreground leading-relaxed">
                  <span className="font-mono text-xs font-semibold text-primary mr-2">
                    {String(q.number).padStart(2, "0")}.
                  </span>
                  {q.text}
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {def.options.map((opt) => {
                    const isChecked = selected === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [q.id]: opt.value }))
                        }
                        aria-pressed={isChecked}
                        className={`text-left rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm transition-all cursor-pointer flex items-center gap-2.5 min-h-[44px] ${
                          isChecked
                            ? "border-primary bg-accent text-accent-foreground ring-1 ring-primary/30 font-medium shadow-2xs"
                            : "border-border bg-surface hover:bg-surface-muted/60 text-foreground"
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] font-semibold ${
                            isChecked
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border-strong text-muted-foreground"
                          }`}
                        >
                          {opt.value}
                        </span>
                        <span className="leading-snug">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </CardBody>
      </Card>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <Badge tone="neutral">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          Respostas sigilosas · Apenas seu psicólogo terá acesso
        </Badge>
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          {submitting ? "Enviando respostas..." : "Enviar respostas com segurança"}
        </Button>
      </div>
    </form>
  );
}

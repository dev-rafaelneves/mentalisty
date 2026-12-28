"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { PublicIntakeForm } from "@/components/public-intake-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge, Card, CardBody, SkipToContentLink } from "@/components/ui/primitives";
import {
  type PublicIntakeValidationResult,
  validatePublicIntakeToken,
} from "@/modules/patients/service";

function PublicAnamnesisContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [validation, setValidation] =
    useState<PublicIntakeValidationResult | null>(null);

  useEffect(() => {
    let active = true;
    validatePublicIntakeToken(token).then((res) => {
      if (active) setValidation(res);
    });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-dvh bg-background text-foreground py-6 sm:py-10 px-4 sm:px-6">
      <SkipToContentLink />
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4">
          <BrandLogo href="" />
          <div className="flex items-center gap-2">
            <Badge tone="sage">
              <ShieldCheck className="h-3 w-3" />
              Seguro · LGPD
            </Badge>
            <ThemeToggle variant="icon" />
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="space-y-6 focus:outline-none">
        {!validation ? (
          <Card>
            <CardBody
              role="status"
              aria-live="polite"
              aria-busy="true"
              className="py-14 flex items-center justify-center gap-2.5 text-sm text-muted-foreground"
            >
              <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
              Validando link seguro...
            </CardBody>
          </Card>
        ) : validation.state === "valid" ? (
          <>
            <section className="rounded-3xl border border-border bg-surface bg-editorial-atmosphere p-6 sm:p-7 shadow-[var(--shadow-card)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
                  {validation.organizationName}
                </p>
                <Badge tone="neutral">
                  <CalendarClock className="h-3 w-3" />
                  Válido até{" "}
                  <span className="font-mono">
                    {validation.expiresAt.toLocaleDateString("pt-BR")}
                  </span>
                </Badge>
              </div>

              <div className="space-y-1.5">
                <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
                  Cadastro &amp; Anamnese Inicial
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Solicitado por{" "}
                  <strong className="text-foreground">
                    {validation.psychologistName}
                  </strong>
                  {validation.psychologistCrp ? (
                    <>
                      {" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        (CRP {validation.psychologistCrp})
                      </span>
                    </>
                  ) : null}
                  . Preencha no seu ritmo — seus dados vão direto para a ficha
                  sigilosa do consultório.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/80 px-3 py-1">
                  <UserCheck className="h-3.5 w-3.5 text-primary" />
                  Sem precisar criar conta
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/80 px-3 py-1">
                  <Lock className="h-3.5 w-3.5 text-primary" />
                  Sigilo profissional (CFP)
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/80 px-3 py-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Uso único · LGPD
                </span>
              </div>
            </section>

            <PublicIntakeForm
              token={token}
              organizationName={validation.organizationName}
              psychologistName={validation.psychologistName}
              psychologistCrp={validation.psychologistCrp}
              templateName={validation.templateName}
              linkedContractToken={validation.linkedContractToken}
              prefill={validation.patientPrefill}
              questions={validation.anamnesisQuestions}
            />
          </>
        ) : validation.state === "used" ? (
          <Card>
            <CardBody className="py-14 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="font-serif text-2xl font-semibold text-foreground">
                Formulário já preenchido
              </h1>
              <p className="mx-auto max-w-md text-sm text-muted-foreground leading-relaxed">
                Este link de uso único já foi enviado com sucesso para{" "}
                <strong className="text-foreground">
                  {validation.organizationName}
                </strong>
                . Caso precise atualizar alguma informação, peça um novo link ao
                seu psicólogo.
              </p>
            </CardBody>
          </Card>
        ) : validation.state === "expired" ? (
          <Card>
            <CardBody className="py-14 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                <Clock className="h-6 w-6" />
              </div>
              <h1 className="font-serif text-2xl font-semibold text-foreground">
                Este link expirou ou já foi utilizado
              </h1>
              <p className="mx-auto max-w-md text-sm text-muted-foreground leading-relaxed">
                Por segurança dos seus dados (LGPD), links de anamnese são de
                uso único e têm prazo limitado. Solicite um novo link ao seu
                psicólogo pelo WhatsApp.
              </p>
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardBody className="py-14 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h1 className="font-serif text-2xl font-semibold text-foreground">
                Link inválido
              </h1>
              <p className="mx-auto max-w-md text-sm text-muted-foreground leading-relaxed">
                Não localizamos este link de anamnese. Confira se o endereço foi
                copiado por completo ou peça um novo link ao seu psicólogo.
              </p>
            </CardBody>
          </Card>
        )}
        </main>

        <footer className="pt-2 pb-4 text-center text-xs text-muted-foreground">
          Protegido por sigilo profissional (CFP) e LGPD ·{" "}
          <Link
            href="/privacidade"
            target="_blank"
            className="text-primary underline-offset-4 hover:underline"
          >
            Política de Privacidade
          </Link>
        </footer>
      </div>
    </div>
  );
}

export default function PublicAnamnesisPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="min-h-dvh flex items-center justify-center bg-background text-sm text-muted-foreground"
        >
          Carregando formulário...
        </div>
      }
    >
      <PublicAnamnesisContent />
    </Suspense>
  );
}

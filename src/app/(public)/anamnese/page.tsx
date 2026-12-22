"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, Loader2, ShieldAlert } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { PublicIntakeForm } from "@/components/public-intake-form";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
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
    <div className="min-h-dvh bg-background py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <BrandLogo href="" />
          <Badge tone="sage">Formulário Seguro · LGPD</Badge>
        </header>

        {!validation ? (
          <Card>
            <CardBody className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Validando link seguro...
            </CardBody>
          </Card>
        ) : validation.state === "valid" ? (
          <>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                {validation.organizationName}
              </p>
              <h1 className="mt-1 font-serif text-3xl font-semibold text-foreground">
                Cadastro &amp; Anamnese Inicial
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Solicitado por <strong>{validation.psychologistName}</strong>
                {validation.psychologistCrp
                  ? ` (CRP ${validation.psychologistCrp})`
                  : ""}
                . Link válido até{" "}
                {validation.expiresAt.toLocaleDateString("pt-BR")}.
              </p>
            </div>

            <PublicIntakeForm
              token={token}
              organizationName={validation.organizationName}
              psychologistName={validation.psychologistName}
              psychologistCrp={validation.psychologistCrp}
              prefill={validation.patientPrefill}
              questions={validation.anamnesisQuestions}
            />
          </>
        ) : validation.state === "used" ? (
          <Card>
            <CardBody className="py-12 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="font-serif text-2xl font-semibold text-foreground">
                Formulário já preenchido
              </h1>
              <p className="mx-auto max-w-md text-sm text-muted-foreground">
                Este link de uso único já foi enviado com sucesso para{" "}
                <strong>{validation.organizationName}</strong>. Caso precise atualizar alguma
                informação, peça um novo link ao seu psicólogo.
              </p>
            </CardBody>
          </Card>
        ) : validation.state === "expired" ? (
          <Card>
            <CardBody className="py-12 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                <Clock className="h-6 w-6" />
              </div>
              <h1 className="font-serif text-2xl font-semibold text-foreground">
                Este link expirou ou já foi utilizado
              </h1>
              <p className="mx-auto max-w-md text-sm text-muted-foreground">
                Por segurança dos seus dados (LGPD), links de anamnese são de uso único e têm prazo
                limitado. Solicite um novo link ao seu psicólogo pelo WhatsApp.
              </p>
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardBody className="py-12 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-800">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h1 className="font-serif text-2xl font-semibold text-foreground">
                Link inválido
              </h1>
              <p className="mx-auto max-w-md text-sm text-muted-foreground">
                Não localizamos este link de anamnese. Confira se o endereço foi copiado por
                completo ou peça um novo link ao seu psicólogo.
              </p>
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function PublicAnamnesisPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center text-sm text-muted-foreground">
          Carregando formulário...
        </div>
      }
    >
      <PublicAnamnesisContent />
    </Suspense>
  );
}

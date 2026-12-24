"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  FileSignature,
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
  FieldLabel,
  Input,
} from "@/components/ui/primitives";
import type { TherapeuticContractDoc } from "@/lib/firebase/types";
import { maskCpfInput } from "@/lib/validators";
import { openContractPrintWindow } from "@/modules/contracts/print-contract";
import {
  submitPublicContractSignature,
  submitPublicContractSignatureSchema,
} from "@/modules/contracts/service";

export function PublicContractForm({
  token,
  contractCode,
  title,
  version,
  organizationName,
  psychologistName,
  psychologistCrp,
  patientNamePrefill,
  renderedBody,
}: {
  token: string;
  contractCode: string;
  title: string;
  version: string;
  organizationName: string;
  psychologistName: string;
  psychologistCrp: string;
  patientNamePrefill: string;
  renderedBody: string;
}) {
  const [signerFullName, setSignerFullName] = useState(patientNamePrefill);
  const [signerCpf, setSignerCpf] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signedSnapshot, setSignedSnapshot] =
    useState<TherapeuticContractDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = submitPublicContractSignatureSchema.safeParse({
      signerFullName,
      signerCpf,
      acceptedTerms,
    });
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      setError(
        "Verifique seu nome completo, CPF válido e a confirmação de aceite antes de assinar.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const { signedContractSnapshot } = await submitPublicContractSignature(
        token,
        parsed.data,
      );
      setSignedSnapshot(signedContractSnapshot);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível registrar a assinatura do contrato.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (signedSnapshot) {
    return (
      <Card className="overflow-hidden">
        <CardBody className="bg-editorial-atmosphere py-12 px-6 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <Badge tone="success">
              Assinado eletronicamente · {signedSnapshot.contractCode}
            </Badge>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-foreground">
              Contrato Terapêutico assinado com segurança!
            </h2>
            <p className="mx-auto max-w-md text-sm text-muted-foreground leading-relaxed">
              Seu aceite foi registrado para{" "}
              <strong className="text-foreground">{psychologistName}</strong>{" "}
              <span className="font-mono text-xs">(CRP {psychologistCrp})</span>{" "}
              e este link de uso único foi encerrado.
            </p>
          </div>

          {signedSnapshot.contentSha256 ? (
            <div className="mx-auto max-w-lg rounded-2xl border border-emerald-200/80 bg-surface/80 dark:border-emerald-900/60 p-4 text-left text-xs space-y-1">
              <p className="font-semibold text-foreground">
                Comprovante de integridade (LGPD &amp; CFP)
              </p>
              <p className="text-muted-foreground">
                Assinante:{" "}
                <strong className="text-foreground">
                  {signedSnapshot.signerFullName}
                </strong>
              </p>
              <p className="text-muted-foreground">
                Data/hora:{" "}
                <span className="font-mono text-foreground">
                  {signedSnapshot.signedAt
                    ? new Date(signedSnapshot.signedAt).toLocaleString("pt-BR")
                    : ""}
                </span>
              </p>
              <p className="text-muted-foreground break-all">
                SHA-256:{" "}
                <span className="font-mono text-[11px] text-foreground">
                  {signedSnapshot.contentSha256}
                </span>
              </p>
            </div>
          ) : null}

          <div className="pt-1">
            <Button
              type="button"
              size="md"
              onClick={() => openContractPrintWindow(signedSnapshot)}
            >
              <Printer className="h-4 w-4" />
              Salvar / Imprimir minha via (PDF)
            </Button>
          </div>
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Rendered Contract Text Card */}
      <Card className="overflow-hidden">
        <CardHeader className="bg-surface-muted/45 border-b border-border/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                Leitura Integral · Versão v{version}
              </p>
              <h2 className="font-serif text-xl font-semibold text-foreground mt-0.5">
                {title}
              </h2>
            </div>
            <Badge tone="neutral">
              <span className="font-mono">{contractCode}</span>
            </Badge>
          </div>
        </CardHeader>

        <CardBody className="pt-5">
          <div className="rounded-2xl border border-border bg-surface-muted/25 p-5 sm:p-6 max-h-[55vh] overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-foreground font-serif">
            {renderedBody}
          </div>
        </CardBody>
      </Card>

      {/* Electronic Signature & LGPD Acceptance Card */}
      <Card className="overflow-hidden border-primary/25">
        <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
          <div className="flex items-center gap-2">
            <FileSignature className="h-5 w-5 text-primary" />
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Assinatura Eletrônica &amp; Aceite LGPD
              </h2>
              <p className="text-xs text-muted-foreground">
                Confirme seus dados abaixo para registrar o aceite com carimbo
                de data/hora e hash criptográfico SHA-256.
              </p>
            </div>
          </div>
        </CardHeader>

        <CardBody className="pt-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="signer-name">
                  Nome completo do(a) assinante *
                </FieldLabel>
                <Input
                  id="signer-name"
                  value={signerFullName}
                  onChange={(e) => setSignerFullName(e.target.value)}
                  placeholder="Digite seu nome completo"
                  required
                  maxLength={160}
                />
                {fieldErrors.signerFullName?.[0] ? (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {fieldErrors.signerFullName[0]}
                  </p>
                ) : null}
              </div>

              <div>
                <FieldLabel htmlFor="signer-cpf">
                  CPF (para autenticação e recibo) *
                </FieldLabel>
                <Input
                  id="signer-cpf"
                  value={signerCpf}
                  onChange={(e) => setSignerCpf(maskCpfInput(e.target.value))}
                  placeholder="000.000.000-00"
                  inputMode="numeric"
                  required
                  className="font-mono"
                />
                {fieldErrors.signerCpf?.[0] ? (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {fieldErrors.signerCpf[0]}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-surface-muted/45 p-4 space-y-2.5">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0"
                />
                <span className="text-xs sm:text-sm leading-relaxed text-foreground">
                  Declaro que li integralmente e concordo com todas as cláusulas
                  deste <strong>Contrato Terapêutico</strong> com{" "}
                  <strong>{psychologistName}</strong> ({organizationName}),
                  bem como com o sigilo profissional (CFP) e o tratamento de
                  dados pessoais e sensíveis de saúde nos termos da{" "}
                  <strong>LGPD (Lei nº 13.709/2018)</strong>.{" "}
                  <Link
                    href="/privacidade"
                    target="_blank"
                    className="text-primary underline underline-offset-4"
                  >
                    Política de Privacidade
                  </Link>
                  . *
                </span>
              </label>
              {fieldErrors.acceptedTerms?.[0] ? (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {fieldErrors.acceptedTerms[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                Registro imutável com timestamp e hash SHA-256
              </span>
              <Button type="submit" size="lg" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSignature className="h-4 w-4" />
                )}
                {submitting
                  ? "Registrando assinatura..."
                  : "Assinar contrato com segurança"}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileSignature,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from "@/components/ui/primitives";
import type { TherapeuticContractDoc } from "@/lib/firebase/types";
import { formatCpf } from "@/lib/validators";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { openContractPrintWindow } from "@/modules/contracts/print-contract";
import {
  auditContractExport,
  createTherapeuticContractForPatient,
  revokePendingContract,
  verifyContractIntegrity,
} from "@/modules/contracts/service";

function buildContractShareUrl(rawToken: string): string {
  const baseUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "https://mentalisty.web.app";
  return `${baseUrl}/contrato?token=${encodeURIComponent(rawToken)}`;
}

export function PatientContractsSection({
  userId,
  organizationId,
  patientId,
  patientDisplayName,
  phoneWhatsapp,
  contracts,
  onReload,
}: {
  userId: string;
  organizationId: string;
  patientId: string;
  patientDisplayName: string;
  phoneWhatsapp: string | null;
  contracts: TherapeuticContractDoc[];
  onReload: () => Promise<void>;
}) {
  const { workspace } = useAuth();
  const emailVerified = workspace?.user.emailVerified ?? false;
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [integrityMap, setIntegrityMap] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const signed = contracts.filter((c) => c.status === "SIGNED");
    if (signed.length === 0) return;

    void Promise.all(
      signed.map(async (c) => [c.id, await verifyContractIntegrity(c)] as const),
    ).then((entries) => {
      if (!active) return;
      const next: Record<string, boolean> = {};
      for (const [id, ok] of entries) {
        next[id] = ok;
      }
      setIntegrityMap(next);
    });

    return () => {
      active = false;
    };
  }, [contracts]);

  async function handleGenerateContract() {
    if (!emailVerified) {
      setError(
        "Confirme seu e-mail profissional antes de gerar links de Contrato Terapêutico para pacientes.",
      );
      return;
    }
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const { contract } = await createTherapeuticContractForPatient(
        { userId, organizationId },
        patientId,
      );
      setNotice(
        `Contrato ${contract.contractCode} gerado! Copie o link abaixo ou envie diretamente pelo WhatsApp para assinatura eletrônica.`,
      );
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar o Contrato Terapêutico.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleCopyUrl(contractId: string, url: string) {
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedId(contractId);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      setError("Não foi possível copiar automaticamente. Selecione o link manualmente.");
    }
  }

  async function handleRevoke(contractId: string) {
    setError(null);
    setNotice(null);
    setBusyId(contractId);
    try {
      await revokePendingContract({ userId, organizationId }, contractId);
      setNotice("Link pendente de contrato revogado com segurança.");
      await onReload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao revogar contrato.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handlePrint(contract: TherapeuticContractDoc) {
    setError(null);
    const opened = openContractPrintWindow(contract);
    if (!opened) {
      setError(
        "Não foi possível preparar a impressão do contrato neste navegador.",
      );
      return;
    }
    await auditContractExport({ userId, organizationId }, contract).catch(
      () => {},
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-terracotta inline-flex items-center gap-1.5">
              <FileSignature className="h-3.5 w-3.5" />
              Contrato Terapêutico Digital · LGPD &amp; SHA-256
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground mt-0.5">
              Contrato de Prestação de Serviços Psicológicos
            </h2>
            <p className="mt-1 text-xs text-muted-foreground max-w-2xl">
              Gere um link de uso único (validade 14 dias) preenchido com seu
              modelo de contrato, honorários e política de faltas. Após assinado
              pelo paciente, fica travado e arquivado com PDF editorial M + Ψ.
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={creating || !emailVerified}
            title={
              !emailVerified
                ? "Confirme seu e-mail profissional para gerar links públicos"
                : undefined
            }
            onClick={handleGenerateContract}
            className="shrink-0"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Gerar contrato para assinatura
          </Button>
        </div>
      </CardHeader>

      <CardBody className="pt-5 space-y-4">
        {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
        {notice ? (
          <AlertBanner tone="success">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {notice}
            </span>
          </AlertBanner>
        ) : null}

        {contracts.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <p className="font-serif text-base font-semibold text-foreground">
              Nenhum contrato terapêutico gerado para este paciente
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Clique em <strong>Gerar contrato para assinatura</strong> acima
              (ou marque a opção de enviar junto no link da Anamnese).
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/80">
            {contracts.map((contract) => {
              const isSigned = contract.status === "SIGNED";
              const isPending = contract.status === "PENDING_SIGNATURE";
              const isExpired =
                isPending && new Date(contract.expiresAt).getTime() <= Date.now();
              const shareUrl =
                isPending && contract.publicToken
                  ? buildContractShareUrl(contract.publicToken)
                  : null;
              const whatsappUrl = shareUrl
                ? buildWhatsAppUrl(
                    phoneWhatsapp ?? "",
                    `Olá ${patientDisplayName}! Segue o link seguro para leitura e assinatura eletrônica do nosso Contrato Terapêutico (${contract.contractCode}): ${shareUrl}`,
                  )
                : null;
              const integrityOk = integrityMap[contract.id];
              const isExpanded = expandedId === contract.id;

              return (
                <div
                  key={contract.id}
                  className="py-4 first:pt-0 last:pb-0 space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-primary">
                          {contract.contractCode}
                        </span>
                        {isSigned ? (
                          <Badge tone="success">
                            <Lock className="h-3 w-3" />
                            Assinado · Imutável
                          </Badge>
                        ) : isPending && !isExpired ? (
                          <Badge tone="warning">Aguardando assinatura</Badge>
                        ) : isPending && isExpired ? (
                          <Badge tone="neutral">Link expirado</Badge>
                        ) : (
                          <Badge tone="neutral">Revogado</Badge>
                        )}
                        {isSigned && integrityOk === true ? (
                          <Badge tone="success">
                            <ShieldCheck className="h-3 w-3" />
                            SHA-256 Íntegro
                          </Badge>
                        ) : isSigned && integrityOk === false ? (
                          <Badge tone="danger">
                            <ShieldAlert className="h-3 w-3" />
                            Divergência SHA-256
                          </Badge>
                        ) : null}
                      </div>

                      <p className="text-sm font-semibold text-foreground">
                        {contract.title}
                      </p>

                      {isSigned && contract.signedAt ? (
                        <p className="text-xs text-muted-foreground">
                          Assinado por{" "}
                          <strong className="text-foreground">
                            {contract.signerFullName}
                          </strong>
                          {contract.signerCpfDigits ? (
                            <>
                              {" "}
                              (CPF{" "}
                              <span className="font-mono">
                                {formatCpf(contract.signerCpfDigits)}
                              </span>
                              )
                            </>
                          ) : null}{" "}
                          em{" "}
                          <span className="font-mono">
                            {new Date(contract.signedAt).toLocaleString("pt-BR")}
                          </span>
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Gerado em{" "}
                          <span className="font-mono">
                            {new Date(contract.createdAt).toLocaleDateString(
                              "pt-BR",
                            )}
                          </span>{" "}
                          · Válido até{" "}
                          <span className="font-mono">
                            {new Date(contract.expiresAt).toLocaleDateString(
                              "pt-BR",
                            )}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant={isSigned ? "primary" : "outline"}
                        size="sm"
                        onClick={() => void handlePrint(contract)}
                      >
                        <Printer className="h-3.5 w-3.5" />
                        {isSigned ? "PDF Assinado (M + Ψ)" : "Prévia PDF"}
                      </Button>

                      {isPending ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busyId === contract.id}
                          onClick={() => void handleRevoke(contract.id)}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Revogar
                        </Button>
                      ) : null}

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setExpandedId((curr) =>
                            curr === contract.id ? null : contract.id,
                          )
                        }
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            Ocultar
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            Ler cláusulas
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Shareable Public Link Bar when Pending */}
                  {shareUrl && !isExpired ? (
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/45 dark:border-emerald-900/60 dark:bg-emerald-950/30 p-3 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        readOnly
                        value={shareUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label="Link público do contrato terapêutico"
                        className="flex-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-mono text-foreground"
                      />
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void handleCopyUrl(contract.id, shareUrl)
                          }
                        >
                          {copiedId === contract.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedId === contract.id ? "Copiado!" : "Copiar"}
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

                  {isExpanded ? (
                    <div className="rounded-2xl border border-border bg-surface-muted/35 p-4 whitespace-pre-wrap text-xs leading-relaxed text-foreground font-serif">
                      {contract.renderedBody}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  Download,
  FileJson2,
  Loader2,
  ShieldAlert,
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
import {
  downloadWorkspaceBackupJson,
  exportWorkspaceBackup,
  type WorkspaceBackupCounts,
} from "@/modules/organizations/backup";

export function BackupPanel({
  userId,
  organizationId,
  organizationSlug,
  emailVerified,
  hasCrp,
  hasPixKey,
  onBackupCompleted,
}: {
  userId: string;
  organizationId: string;
  organizationSlug: string;
  emailVerified: boolean;
  hasCrp: boolean;
  hasPixKey: boolean;
  onBackupCompleted?: () => Promise<void>;
}) {
  const [includePrivateNotes, setIncludePrivateNotes] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastBackup, setLastBackup] = useState<{
    exportedAt: string;
    checksum: string;
    counts: WorkspaceBackupCounts;
  } | null>(null);

  async function handleExportBackup() {
    setError(null);
    setBusy(true);
    try {
      const envelope = await exportWorkspaceBackup(
        { userId, organizationId },
        { includePrivateNotes },
      );
      downloadWorkspaceBackupJson(envelope, organizationSlug);
      setLastBackup({
        exportedAt: envelope.payload.exportedAt,
        checksum: envelope.sha256Checksum,
        counts: envelope.payload.counts,
      });
      if (onBackupCompleted) {
        await onBackupCompleted();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar o backup JSON.",
      );
    } finally {
      setBusy(false);
    }
  }

  const checklist = [
    {
      label: "E-mail profissional verificado",
      done: emailVerified,
      hint: emailVerified
        ? "Conta confirmada no Firebase Auth."
        : "Acesse a aba Segurança para confirmar seu e-mail.",
    },
    {
      label: "Número do CRP cadastrado",
      done: hasCrp,
      hint: hasCrp
        ? "Pronto para carimbar evoluções, recibos e declarações CFP."
        : "Informe seu CRP na aba Perfil, Pix & WhatsApp.",
    },
    {
      label: "Chave Pix configurada",
      done: hasPixKey,
      hint: hasPixKey
        ? "Cobranças no WhatsApp já incluem sua chave automaticamente."
        : "Cadastre sua chave Pix na aba Perfil, Pix & WhatsApp.",
    },
    {
      label: "Backup local periódico (JSON)",
      done: Boolean(lastBackup),
      hint: lastBackup
        ? "Backup gerado nesta sessão — guarde em local seguro com senha."
        : "Recomendamos baixar uma cópia local ao menos 1 vez por mês.",
    },
  ];

  const completedCount = checklist.filter((i) => i.done).length;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground inline-flex items-center gap-2">
                <FileJson2 className="h-5 w-5 text-primary" />
                Backup Local &amp; Portabilidade (LGPD)
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Baixe uma cópia completa e estruturada do seu consultório em JSON
                com verificação de integridade SHA-256.
              </p>
            </div>
            <Badge tone="sage">Plano Spark · Portabilidade Total</Badge>
          </div>
        </CardHeader>

        <CardBody className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs text-amber-950 space-y-1.5">
            <p className="font-semibold inline-flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Cuidado com sigilo do arquivo baixado
            </p>
            <p className="leading-relaxed">
              O arquivo JSON contém dados pessoais e clínicos dos seus pacientes
              em formato legível para garantir portabilidade total (Art. 18 da
              LGPD). Armazene o backup exclusivamente em pasta criptografada,
              pendrive protegido ou cofre pessoal com senha — nunca envie por
              e-mail ou aplicativos de mensagem.
            </p>
          </div>

          <label className="flex items-start gap-2.5 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={includePrivateNotes}
              onChange={(e) => setIncludePrivateNotes(e.target.checked)}
              className="mt-1 h-4 w-4 accent-primary"
            />
            <span>
              <strong>Incluir Anotações Privadas (Registro Documental)</strong>
              <span className="block text-xs text-muted-foreground">
                Desmarque se quiser gerar um backup apenas administrativo e do
                Prontuário Psicológico oficial.
              </span>
            </span>
          </label>

          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

          {lastBackup ? (
            <AlertBanner tone="success" title="Backup JSON exportado com sucesso">
              <div className="space-y-1 text-xs mt-1">
                <p>
                  {lastBackup.counts.patients} paciente(s) ·{" "}
                  {lastBackup.counts.sessions} sessão(ões) ·{" "}
                  {lastBackup.counts.clinicalEvolutions} evolução(ões) (
                  {lastBackup.counts.clinicalAddendums} adendo(s)) ·{" "}
                  {lastBackup.counts.privateNotes} nota(s) privada(s) ·{" "}
                  {lastBackup.counts.financialEntries} lançamento(s) financeiros.
                </p>
                <p className="font-mono text-[11px]">
                  SHA-256: {lastBackup.checksum.slice(0, 24)}...
                </p>
              </div>
            </AlertBanner>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <Link href="/privacidade" className="text-primary hover:underline">
                Política de Privacidade (LGPD)
              </Link>
              <span>·</span>
              <Link href="/termos" className="text-primary hover:underline">
                Termos de Uso
              </Link>
            </div>

            <Button type="button" disabled={busy} onClick={handleExportBackup}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {busy ? "Gerando backup..." : "Baixar backup completo (JSON)"}
            </Button>
          </div>
        </CardBody>
      </Card>

      {/* Beta Readiness Checklist */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground inline-flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Checklist de Prontidão do Consultório (Beta Fechado)
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Boas práticas recomendadas antes de usar no dia a dia com seus
                pacientes.
              </p>
            </div>
            <Badge
              tone={completedCount === checklist.length ? "success" : "sage"}
            >
              {completedCount}/{checklist.length} concluídos
            </Badge>
          </div>
        </CardHeader>
        <CardBody className="divide-y divide-border">
          {checklist.map((item) => (
            <div
              key={item.label}
              className="py-3 flex items-start gap-3 text-sm"
            >
              {item.done ? (
                <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-medium text-foreground">{item.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {item.hint}
                </p>
              </div>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}

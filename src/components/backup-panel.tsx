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

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? `${count} ${singular}` : `${count} ${plural}`;
}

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
  const readinessPercent = Math.round((completedCount / checklist.length) * 100);

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                Art. 18 LGPD · Portabilidade Total
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground inline-flex items-center gap-2 mt-0.5">
                <FileJson2 className="h-5 w-5 text-primary" />
                Backup Local &amp; Portabilidade
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Baixe uma cópia completa e estruturada do seu consultório em
                JSON com verificação de integridade SHA-256.
              </p>
            </div>
            <Badge tone="sage">SHA-256 · JSON</Badge>
          </div>
        </CardHeader>

        <CardBody className="pt-5 space-y-4">
          <div className="rounded-2xl border border-amber-200/90 bg-amber-50/60 dark:border-amber-800/60 dark:bg-amber-950/30 p-4 text-xs text-amber-950 dark:text-amber-200 space-y-1.5">
            <p className="font-semibold inline-flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Cuidado com sigilo do arquivo baixado
            </p>
            <p className="leading-relaxed opacity-90">
              O arquivo JSON contém dados pessoais e clínicos dos seus pacientes
              em formato legível para garantir portabilidade total (Art. 18 da
              LGPD). Armazene o backup exclusivamente em pasta criptografada,
              pendrive protegido ou cofre pessoal com senha — nunca envie por
              e-mail ou aplicativos de mensagem.
            </p>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5 text-sm text-foreground cursor-pointer hover:bg-surface-muted/60 transition-colors">
            <input
              type="checkbox"
              checked={includePrivateNotes}
              onChange={(e) => setIncludePrivateNotes(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-primary shrink-0"
            />
            <span>
              <strong>Incluir Anotações Privadas (Registro Documental)</strong>
              <span className="block text-xs text-muted-foreground mt-0.5">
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
                  {pluralize(lastBackup.counts.patients, "paciente", "pacientes")}{" "}
                  ·{" "}
                  {pluralize(lastBackup.counts.sessions, "sessão", "sessões")} ·{" "}
                  {pluralize(
                    lastBackup.counts.clinicalEvolutions,
                    "evolução",
                    "evoluções",
                  )}{" "}
                  (
                  {pluralize(
                    lastBackup.counts.clinicalAddendums,
                    "adendo",
                    "adendos",
                  )}
                  ) ·{" "}
                  {pluralize(
                    lastBackup.counts.privateNotes,
                    "anotação privada",
                    "anotações privadas",
                  )}{" "}
                  ·{" "}
                  {pluralize(
                    lastBackup.counts.financialEntries,
                    "lançamento financeiro",
                    "lançamentos financeiros",
                  )}
                  .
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

      {/* Operational Readiness Checklist */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground inline-flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Checklist de Prontidão do Consultório
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Boas práticas recomendadas de segurança, conformidade CFP e
                rotina de atendimento.
              </p>
            </div>
            <Badge
              tone={completedCount === checklist.length ? "success" : "sage"}
            >
              <span className="font-mono">
                {completedCount}/{checklist.length}
              </span>{" "}
              concluídos
            </Badge>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${readinessPercent}%` }}
            />
          </div>
        </CardHeader>
        <CardBody className="divide-y divide-border/80">
          {checklist.map((item) => (
            <div
              key={item.label}
              className="py-3.5 flex items-start gap-3 text-sm"
            >
              {item.done ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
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

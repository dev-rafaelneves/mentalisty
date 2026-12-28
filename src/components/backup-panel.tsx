"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  Download,
  Eye,
  EyeOff,
  FileJson2,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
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
import {
  downloadWorkspaceBackupJson,
  exportWorkspaceBackup,
  type WorkspaceBackupCounts,
  type WorkspaceBackupEnvelope,
} from "@/modules/organizations/backup";
import {
  BACKUP_MIN_PASSPHRASE_LENGTH,
  decryptWorkspaceBackup,
  downloadEncryptedWorkspaceBackup,
  encryptWorkspaceBackup,
  type EncryptedWorkspaceBackupEnvelope,
} from "@/modules/organizations/backup-crypto";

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
  const [exportMode, setExportMode] = useState<"encrypted" | "plain">(
    "encrypted",
  );
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastBackup, setLastBackup] = useState<{
    exportedAt: string;
    checksum: string;
    encrypted: boolean;
    counts: WorkspaceBackupCounts;
  } | null>(null);

  // Local decrypt & verify state
  const [decryptFileName, setDecryptFileName] = useState<string | null>(null);
  const [decryptRawJson, setDecryptRawJson] = useState<string | null>(null);
  const [decryptPassphrase, setDecryptPassphrase] = useState("");
  const [decryptBusy, setDecryptBusy] = useState(false);
  const [decryptError, setDecryptError] = useState<string | null>(null);
  const [decryptedResult, setDecryptedResult] = useState<{
    envelope: WorkspaceBackupEnvelope;
    integrityValid: boolean;
  } | null>(null);

  async function handleExportBackup() {
    if (!emailVerified) {
      setError(
        "Confirme seu e-mail profissional antes de exportar o backup completo do consultório.",
      );
      return;
    }
    setError(null);

    if (exportMode === "encrypted") {
      if (passphrase.length < BACKUP_MIN_PASSPHRASE_LENGTH) {
        setError(
          `Defina uma senha de criptografia com pelo menos ${BACKUP_MIN_PASSPHRASE_LENGTH} caracteres.`,
        );
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setError("As senhas de criptografia não coincidem.");
        return;
      }
    }

    setBusy(true);
    try {
      const envelope = await exportWorkspaceBackup(
        { userId, organizationId },
        { includePrivateNotes },
      );

      if (exportMode === "encrypted") {
        const encrypted = await encryptWorkspaceBackup(envelope, passphrase);
        downloadEncryptedWorkspaceBackup(encrypted, organizationSlug);
        setPassphrase("");
        setConfirmPassphrase("");
      } else {
        downloadWorkspaceBackupJson(envelope, organizationSlug);
      }

      setLastBackup({
        exportedAt: envelope.payload.exportedAt,
        checksum: envelope.sha256Checksum,
        encrypted: exportMode === "encrypted",
        counts: envelope.payload.counts,
      });
      if (onBackupCompleted) {
        await onBackupCompleted();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar o backup.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDecryptFileSelect(
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    setDecryptError(null);
    setDecryptedResult(null);
    const file = e.target.files?.[0];
    if (!file) {
      setDecryptFileName(null);
      setDecryptRawJson(null);
      return;
    }
    setDecryptFileName(file.name);
    const text = await file.text();
    setDecryptRawJson(text);
  }

  async function handleDecryptAndVerify(e: React.FormEvent) {
    e.preventDefault();
    setDecryptError(null);
    setDecryptedResult(null);

    if (!decryptRawJson) {
      setDecryptError("Selecione um arquivo .mentalisty.enc.json primeiro.");
      return;
    }

    setDecryptBusy(true);
    try {
      const parsed = JSON.parse(
        decryptRawJson,
      ) as EncryptedWorkspaceBackupEnvelope;
      const result = await decryptWorkspaceBackup(parsed, decryptPassphrase);
      setDecryptedResult(result);
    } catch (err) {
      setDecryptError(
        err instanceof Error
          ? err.message
          : "Não foi possível descriptografar o arquivo selecionado.",
      );
    } finally {
      setDecryptBusy(false);
    }
  }

  const checklist = [
    {
      label: "E-mail profissional verificado",
      done: emailVerified,
      hint: emailVerified
        ? "Conta confirmada no Firebase Auth."
        : "Acesse a aba Segurança ou o banner no topo para confirmar seu e-mail.",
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
      label: "Backup local periódico (AES-256-GCM / JSON)",
      done: Boolean(lastBackup),
      hint: lastBackup
        ? "Backup gerado nesta sessão — guarde em local seguro."
        : "Recomendamos baixar uma cópia criptografada ao menos 1 vez por mês.",
    },
  ];

  const completedCount = checklist.filter((i) => i.done).length;
  const readinessPercent = Math.round((completedCount / checklist.length) * 100);

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Art. 18 &amp; Art. 46 LGPD · Portabilidade Segura
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground inline-flex items-center gap-2 mt-0.5">
              <FileJson2 className="h-5 w-5 text-primary" />
              Backup Local &amp; Portabilidade
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Baixe uma cópia completa do seu consultório protegida por
              criptografia AES-256-GCM local (recomendado) ou em JSON aberto com
              verificação SHA-256.
            </p>
          </div>
        </CardHeader>

        <CardBody className="pt-5 space-y-4">
          {!emailVerified ? (
            <AlertBanner
              tone="warning"
              title="Verificação de e-mail obrigatória para exportar backup"
            >
              Confirme seu endereço de e-mail profissional antes de gerar o
              backup completo do consultório.
            </AlertBanner>
          ) : null}

          {/* Export Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setExportMode("encrypted");
                setError(null);
              }}
              aria-pressed={exportMode === "encrypted"}
              className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                exportMode === "encrypted"
                  ? "border-primary bg-accent/60 ring-1 ring-primary/25"
                  : "border-border bg-surface hover:bg-surface-muted/45"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Lock className="h-4 w-4 text-primary" />
                  Criptografado (AES-256-GCM)
                </span>
                <Badge tone="success">Recomendado</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Criptografado localmente no seu navegador com senha pessoal
                (PBKDF2-SHA256). Seguro para guardar em nuvem ou pendrive.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setExportMode("plain");
                setError(null);
              }}
              aria-pressed={exportMode === "plain"}
              className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                exportMode === "plain"
                  ? "border-primary bg-accent/60 ring-1 ring-primary/25"
                  : "border-border bg-surface hover:bg-surface-muted/45"
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <FileJson2 className="h-4 w-4 text-muted-foreground" />
                JSON aberto (legível)
              </span>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Para portabilidade direta ou leitura imediata. Exige cuidado
                redobrado no armazenamento local.
              </p>
            </button>
          </div>

          {exportMode === "encrypted" ? (
            <div className="rounded-2xl border border-border bg-surface-muted/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-foreground inline-flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-primary" />
                  Senha de criptografia do arquivo (nunca enviada ao servidor)
                </p>
                <button
                  type="button"
                  onClick={() => setShowPassphrase((v) => !v)}
                  className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {showPassphrase ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Ocultar
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      Mostrar
                    </>
                  )}
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="backup_passphrase">
                    Senha do backup (mín. {BACKUP_MIN_PASSPHRASE_LENGTH} caracteres) *
                  </FieldLabel>
                  <Input
                    id="backup_passphrase"
                    type={showPassphrase ? "text" : "password"}
                    autoComplete="new-password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Escolha uma frase-senha forte"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="backup_passphrase_confirm">
                    Confirmar senha *
                  </FieldLabel>
                  <Input
                    id="backup_passphrase_confirm"
                    type={showPassphrase ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    placeholder="Repita a senha do backup"
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Guarde esta senha em um gerenciador de senhas seguro. Como a
                criptografia ocorre 100% no seu navegador, o Mentalisty não tem
                acesso a ela e não pode recuperá-la se perdida.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-amber-200/90 bg-amber-50/60 dark:border-amber-800/60 dark:bg-amber-950/30 p-4 text-xs text-amber-950 dark:text-amber-200 space-y-1.5">
              <p className="font-semibold inline-flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Atenção: arquivo JSON aberto sem criptografia
              </p>
              <p className="leading-relaxed opacity-90">
                O arquivo JSON contém dados pessoais e clínicos dos seus
                pacientes em formato legível. Armazene exclusivamente em pasta
                criptografada ou cofre pessoal — nunca envie por e-mail ou
                aplicativos de mensagem.
              </p>
            </div>
          )}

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
            <AlertBanner
              tone="success"
              title={
                lastBackup.encrypted
                  ? "Backup criptografado (AES-256-GCM) exportado com sucesso"
                  : "Backup JSON exportado com sucesso"
              }
            >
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

            <Button
              type="button"
              disabled={busy || !emailVerified}
              onClick={handleExportBackup}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : exportMode === "encrypted" ? (
                <Lock className="h-4 w-4" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {busy
                ? "Gerando backup..."
                : exportMode === "encrypted"
                  ? "Baixar backup criptografado"
                  : "Baixar backup aberto (JSON)"}
            </Button>
          </div>
        </CardBody>
      </Card>

      {/* Local Decrypt & Verify Utility */}
      <Card>
        <CardHeader>
          <h2 className="font-serif text-xl font-semibold text-foreground inline-flex items-center gap-2">
            <Unlock className="h-5 w-5 text-primary" />
            Verificar ou Descriptografar Backup Local
          </h2>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Valide a integridade (AES-256-GCM + SHA-256) e abra um arquivo{" "}
            <code className="font-mono">.mentalisty.enc.json</code> diretamente
            no navegador — nenhum dado sai do seu dispositivo.
          </p>
        </CardHeader>
        <CardBody>
          <form onSubmit={handleDecryptAndVerify} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="decrypt_file">
                  Arquivo criptografado (.enc.json)
                </FieldLabel>
                <Input
                  id="decrypt_file"
                  type="file"
                  accept=".json,application/json"
                  onChange={handleDecryptFileSelect}
                  className="pt-2 text-xs"
                />
                {decryptFileName ? (
                  <p className="mt-1 text-[11px] font-mono text-muted-foreground truncate">
                    Selecionado: {decryptFileName}
                  </p>
                ) : null}
              </div>

              <div>
                <FieldLabel htmlFor="decrypt_passphrase">
                  Senha do backup
                </FieldLabel>
                <Input
                  id="decrypt_passphrase"
                  type="password"
                  value={decryptPassphrase}
                  onChange={(e) => setDecryptPassphrase(e.target.value)}
                  placeholder="Digite a senha usada na exportação"
                />
              </div>
            </div>

            {decryptError ? (
              <AlertBanner tone="danger">{decryptError}</AlertBanner>
            ) : null}

            {decryptedResult ? (
              <AlertBanner
                tone={decryptedResult.integrityValid ? "success" : "danger"}
                title={
                  decryptedResult.integrityValid
                    ? "Backup descriptografado e íntegro (AES-256-GCM + SHA-256 verificados)"
                    : "Atenção: falha na verificação de checksum SHA-256"
                }
              >
                <div className="mt-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <span>
                    Exportado em{" "}
                    <span className="font-mono">
                      {new Date(
                        decryptedResult.envelope.payload.exportedAt,
                      ).toLocaleString("pt-BR")}
                    </span>{" "}
                    ·{" "}
                    {pluralize(
                      decryptedResult.envelope.payload.counts.patients,
                      "paciente",
                      "pacientes",
                    )}{" "}
                    ·{" "}
                    {pluralize(
                      decryptedResult.envelope.payload.counts
                        .clinicalEvolutions,
                      "evolução",
                      "evoluções",
                    )}
                    .
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadWorkspaceBackupJson(
                        decryptedResult.envelope,
                        organizationSlug,
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    Baixar JSON descriptografado
                  </Button>
                </div>
              </AlertBanner>
            ) : null}

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={decryptBusy || !decryptRawJson || !decryptPassphrase}
              >
                {decryptBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Unlock className="h-4 w-4" />
                )}
                {decryptBusy
                  ? "Verificando..."
                  : "Descriptografar e verificar integridade"}
              </Button>
            </div>
          </form>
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

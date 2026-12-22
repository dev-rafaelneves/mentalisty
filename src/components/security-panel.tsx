"use client";

import { useState } from "react";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  updatePassword,
} from "firebase/auth";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  MailCheck,
  MailWarning,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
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
import { auditLog } from "@/lib/audit";

export function SecurityPanel() {
  const { firebaseUser, workspace, refreshWorkspace } = useAuth();
  const [resending, setResending] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdNotice, setPwdNotice] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);

  if (!firebaseUser || !workspace) return null;

  async function handleResendVerification() {
    if (!firebaseUser || !workspace) return;
    setVerifyNotice(null);
    setVerifyError(null);
    setResending(true);
    try {
      await sendEmailVerification(firebaseUser);
      await auditLog({
        organizationId: workspace.organization.id,
        actorUserId: workspace.user.id,
        action: "EMAIL_VERIFICATION_SENT",
        resourceType: "user_security",
        resourceId: workspace.user.id,
      });
      setVerifyNotice(
        `E-mail de confirmação enviado para ${firebaseUser.email}. Após clicar no link, clique em "Já confirmei".`,
      );
    } catch {
      setVerifyError(
        "Não foi possível reenviar agora. Aguarde alguns instantes e tente novamente.",
      );
    } finally {
      setResending(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser?.email || !workspace) return;
    setPwdError(null);
    setPwdNotice(null);

    if (newPassword.length < 8) {
      setPwdError("A nova senha deve ter no mínimo 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError("As novas senhas não conferem.");
      return;
    }

    setChangingPwd(true);
    try {
      const credential = EmailAuthProvider.credential(
        firebaseUser.email,
        currentPassword,
      );
      await reauthenticateWithCredential(firebaseUser, credential);
      await updatePassword(firebaseUser, newPassword);
      await auditLog({
        organizationId: workspace.organization.id,
        actorUserId: workspace.user.id,
        action: "PASSWORD_CHANGED",
        resourceType: "user_security",
        resourceId: workspace.user.id,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwdNotice("Senha atualizada com sucesso.");
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      if (
        code === "auth/wrong-password" ||
        code === "auth/invalid-credential"
      ) {
        setPwdError("A senha atual está incorreta.");
      } else {
        setPwdError("Não foi possível alterar a senha. Tente novamente.");
      }
    } finally {
      setChangingPwd(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Email verification */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {workspace.user.emailVerified ? (
                <MailCheck className="h-5 w-5 text-success" />
              ) : (
                <MailWarning className="h-5 w-5 text-warning" />
              )}
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Verificação de E-mail
              </h2>
            </div>
            <Badge tone={workspace.user.emailVerified ? "success" : "warning"}>
              {workspace.user.emailVerified ? "Verificado" : "Pendente"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Confirme seu endereço <strong>{workspace.user.email}</strong> para
            garantir recuperação segura de acesso.
          </p>
        </CardHeader>
        <CardBody className="space-y-3">
          {verifyError ? <AlertBanner tone="danger">{verifyError}</AlertBanner> : null}
          {verifyNotice ? (
            <AlertBanner tone="success">{verifyNotice}</AlertBanner>
          ) : null}

          {workspace.user.emailVerified ? (
            <p className="text-sm text-emerald-900 inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-success" />
              Seu e-mail profissional está confirmado.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={resending}
                onClick={handleResendVerification}
              >
                {resending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Reenviar e-mail de confirmação
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refreshWorkspace()}
              >
                Já confirmei (atualizar status)
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Change password */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            <h2 className="font-serif text-xl font-semibold text-foreground">
              Alterar Senha
            </h2>
          </div>
        </CardHeader>
        <CardBody>
          <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
            {pwdError ? <AlertBanner tone="danger">{pwdError}</AlertBanner> : null}
            {pwdNotice ? <AlertBanner tone="success">{pwdNotice}</AlertBanner> : null}

            <div>
              <FieldLabel htmlFor="currentPassword">Senha atual</FieldLabel>
              <Input
                id="currentPassword"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="newPassword">Nova senha (mín. 8 caracteres)</FieldLabel>
              <Input
                id="newPassword"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="confirmNewPassword">Confirmar nova senha</FieldLabel>
              <Input
                id="confirmNewPassword"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={changingPwd}>
              {changingPwd ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Atualizar senha
            </Button>
          </form>
        </CardBody>
      </Card>

      {/* Honest Spark vs Blaze MFA info + LGPD/CFP rules summary */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Proteção Multi-Tenant &amp; MFA/2FA
              </h2>
            </div>
            <Badge tone="sage">Firebase Spark</Badge>
          </div>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3 text-sm">
            <div className="rounded-xl bg-surface-muted/60 p-3.5">
              <p className="font-semibold text-foreground">Firestore Security Rules</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Isolamento estrito por organização (`organizations/&#123;orgId&#125;`) validado nos servidores do Google.
              </p>
            </div>
            <div className="rounded-xl bg-surface-muted/60 p-3.5">
              <p className="font-semibold text-foreground">Auditoria Imutável</p>
              <p className="mt-1 text-xs text-muted-foreground">
                `audit_logs` permite apenas criação e leitura — alteração e exclusão bloqueadas nas Rules.
              </p>
            </div>
            <div className="rounded-xl bg-surface-muted/60 p-3.5">
              <p className="font-semibold text-foreground">Guarda Mínima CFP</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Exclusão física de pacientes, anamneses e sessões bloqueada nas Rules (5 anos — Res. CFP 01/2009).
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface-muted/40 p-4 flex items-start gap-3">
            <Sparkles className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <p className="font-semibold text-foreground text-sm">
                Autenticação em 2 Etapas (MFA/TOTP nativo)
              </p>
              <p className="mt-1">
                O Mentalisty está rodando 100% no plano gratuito <strong>Firebase Spark</strong>. Para
                garantir segurança real (sem 2FA simulado apenas no navegador), o MFA/TOTP nativo do
                Firebase Auth fica disponível automaticamente caso você ative o{" "}
                <strong>Identity Platform (plano Blaze)</strong> no futuro.
              </p>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

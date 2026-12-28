"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sendEmailVerification } from "firebase/auth";
import {
  Clock,
  Loader2,
  LogOut,
  MailWarning,
  RefreshCw,
  Send,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { AlertBanner, Button } from "@/components/ui/primitives";
import { auditLog } from "@/lib/audit";

export const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
export const INACTIVITY_WARNING_MS = 28 * 60 * 1000;

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function SessionSecurityGuard({
  emailVerified,
}: {
  emailVerified: boolean;
}) {
  const router = useRouter();
  const { firebaseUser, workspace, refreshWorkspace, signOut } = useAuth();

  const lastActivityRef = useRef<number>(Date.now());
  const loggingOutRef = useRef(false);

  const [warningRemainingSec, setWarningRemainingSec] = useState<number | null>(
    null,
  );
  const [resendingEmail, setResendingEmail] = useState(false);
  const [refreshingEmail, setRefreshingEmail] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const resetActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
    setWarningRemainingSec((prev) => (prev !== null ? null : prev));
  }, []);

  const performInactivityLogout = useCallback(async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    try {
      await signOut();
    } finally {
      router.replace("/entrar?motivo=inatividade");
    }
  }, [router, signOut]);

  useEffect(() => {
    lastActivityRef.current = Date.now();
    loggingOutRef.current = false;

    let lastThrottle = 0;
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastThrottle < 2000) return;
      lastThrottle = now;
      // Do not auto-dismiss once the 2-minute warning modal is visible — require explicit click
      if (now - lastActivityRef.current < INACTIVITY_WARNING_MS) {
        lastActivityRef.current = now;
      }
    };

    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "touchstart",
      "scroll",
      "mousemove",
    ];
    for (const evt of events) {
      window.addEventListener(evt, handleActivity, { passive: true });
    }

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= INACTIVITY_TIMEOUT_MS) {
        void performInactivityLogout();
      } else if (elapsed >= INACTIVITY_WARNING_MS) {
        setWarningRemainingSec((INACTIVITY_TIMEOUT_MS - elapsed) / 1000);
      } else {
        setWarningRemainingSec(null);
      }
    }, 1000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, handleActivity);
      }
      window.clearInterval(interval);
    };
  }, [performInactivityLogout]);

  async function handleResendVerification() {
    if (!firebaseUser) return;
    setVerifyError(null);
    setVerifyNotice(null);
    setResendingEmail(true);
    try {
      await sendEmailVerification(firebaseUser);
      if (workspace) {
        await auditLog({
          organizationId: workspace.organization.id,
          actorUserId: workspace.user.id,
          action: "EMAIL_VERIFICATION_SENT",
          resourceType: "user",
          resourceId: workspace.user.id,
        }).catch(() => {});
      }
      setVerifyNotice(
        `Novo link de confirmação enviado para ${firebaseUser.email}. Verifique sua caixa de entrada e spam.`,
      );
    } catch {
      setVerifyError(
        "Não foi possível reenviar agora. Aguarde alguns instantes e tente novamente.",
      );
    } finally {
      setResendingEmail(false);
    }
  }

  async function handleCheckVerified() {
    setVerifyError(null);
    setVerifyNotice(null);
    setRefreshingEmail(true);
    try {
      await refreshWorkspace();
    } finally {
      setRefreshingEmail(false);
    }
  }

  return (
    <>
      {!emailVerified ? (
        <div className="mb-5">
          <AlertBanner
            tone="warning"
            title="Confirme seu e-mail profissional para liberar links públicos e backup"
          >
            <div className="mt-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs leading-relaxed">
                Por segurança (LGPD e sigilo CFP), o envio de links públicos
                para pacientes (Anamnese, Contrato e Escalas) e a exportação de
                Backup só ficam liberados após confirmar seu endereço de e-mail.
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={resendingEmail}
                  onClick={handleResendVerification}
                >
                  {resendingEmail ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Reenviar e-mail
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={refreshingEmail}
                  onClick={handleCheckVerified}
                >
                  {refreshingEmail ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Já confirmei
                </Button>
              </div>
            </div>
            {verifyNotice ? (
              <p className="mt-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                {verifyNotice}
              </p>
            ) : null}
            {verifyError ? (
              <p className="mt-2 text-xs font-medium text-danger inline-flex items-center gap-1">
                <MailWarning className="h-3.5 w-3.5" />
                {verifyError}
              </p>
            ) : null}
          </AlertBanner>
        </div>
      ) : null}

      {warningRemainingSec !== null ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="inactivity-dialog-title"
          aria-describedby="inactivity-dialog-desc"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-[var(--shadow-elevated)] space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                <Clock className="h-5 w-5" />
              </span>
              <div>
                <h2
                  id="inactivity-dialog-title"
                  className="font-serif text-xl font-semibold text-foreground"
                >
                  Sessão prestes a expirar
                </h2>
                <p
                  id="inactivity-dialog-desc"
                  className="mt-1 text-sm text-muted-foreground leading-relaxed"
                >
                  Para proteger o sigilo dos prontuários, encerraremos sua
                  sessão automaticamente em{" "}
                  <strong className="font-mono text-foreground">
                    {formatCountdown(warningRemainingSec)}
                  </strong>{" "}
                  por inatividade.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void performInactivityLogout()}
              >
                <LogOut className="h-4 w-4" />
                Sair agora
              </Button>
              <Button type="button" size="sm" onClick={resetActivity}>
                Continuar conectado
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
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

export function TwoFactorPanel({
  initialEnabled,
}: {
  initialEnabled: boolean;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [step, setStep] = useState<"idle" | "setup" | "disable">("idle");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function recordAudit(event: "TWO_FACTOR_ENABLED" | "TWO_FACTOR_DISABLED") {
    await fetch("/api/security/audit-2fa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event }),
    }).catch(() => {});
  }

  async function handleStartEnable(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const res = await authClient.twoFactor.enable({ password });
      const totpData =
        res.data && "totpURI" in res.data ? res.data : null;

      if (res.error || !totpData?.totpURI) {
        setError(
          res.error?.message ||
            "Senha incorreta ou não foi possível iniciar a configuração do 2FA.",
        );
        setLoading(false);
        return;
      }

      const dataUrl = await QRCode.toDataURL(totpData.totpURI, {
        width: 220,
        margin: 1,
      });

      setTotpUri(totpData.totpURI);
      setQrDataUrl(dataUrl);
      setBackupCodes(totpData.backupCodes ?? []);
      setPassword("");
      setStep("setup");
    } catch {
      setError("Erro ao gerar chave TOTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyEnable(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authClient.twoFactor.verifyTotp({
        code: totpCode.trim(),
      });
      if (res.error) {
        setError(
          res.error.message ||
            "Código TOTP inválido. Confira o horário do seu celular e tente novamente.",
        );
        setLoading(false);
        return;
      }

      await recordAudit("TWO_FACTOR_ENABLED");
      setEnabled(true);
      setStep("idle");
      setTotpCode("");
      setQrDataUrl(null);
      setTotpUri(null);
      setNotice(
        "Autenticação em 2 etapas (2FA) ativada! Guarde seus códigos de recuperação em local seguro.",
      );
      router.refresh();
    } catch {
      setError("Não foi possível confirmar o código TOTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDisable(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authClient.twoFactor.disable({ password });
      if (res.error) {
        setError(res.error.message || "Senha incorreta.");
        setLoading(false);
        return;
      }

      await recordAudit("TWO_FACTOR_DISABLED");
      setEnabled(false);
      setStep("idle");
      setPassword("");
      setBackupCodes([]);
      setNotice("Autenticação em 2 etapas desativada.");
      router.refresh();
    } catch {
      setError("Erro ao desativar 2FA.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {enabled ? (
              <ShieldCheck className="h-5 w-5 text-success" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-warning" />
            )}
            <h2 className="font-serif text-xl font-semibold text-foreground">
              Autenticação em 2 Etapas (2FA / TOTP)
            </h2>
          </div>
          <Badge tone={enabled ? "success" : "warning"}>
            {enabled ? "Ativo" : "Opcional · Recomendado"}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Adicione uma camada extra de proteção ao acesso dos seus prontuários usando
          Google Authenticator, Authy ou 1Password.
        </p>
      </CardHeader>

      <CardBody className="space-y-4">
        {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
        {notice ? (
          <AlertBanner tone="success">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              {notice}
            </span>
          </AlertBanner>
        ) : null}

        {backupCodes.length > 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-amber-950">
                Códigos de recuperação (salve agora)
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigator.clipboard?.writeText(backupCodes.join("\n"))}
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar
              </Button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-amber-950">
              {backupCodes.map((code) => (
                <span
                  key={code}
                  className="rounded-md border border-amber-200 bg-white px-2 py-1 text-center"
                >
                  {code}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {!enabled && step === "idle" ? (
          <form onSubmit={handleStartEnable} className="max-w-md space-y-3">
            <div>
              <FieldLabel htmlFor="enable2faPassword">
                Confirme sua senha atual para gerar o QR Code
              </FieldLabel>
              <Input
                id="enable2faPassword"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha atual"
              />
            </div>
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              Configurar 2FA agora
            </Button>
          </form>
        ) : null}

        {step === "setup" && qrDataUrl ? (
          <div className="grid gap-6 md:grid-cols-2 items-start">
            <div className="rounded-xl border border-border bg-surface-muted/40 p-4 flex flex-col items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt="QR Code para aplicativo autenticador 2FA"
                className="h-48 w-48 rounded-lg bg-white p-2 border border-border"
              />
              {totpUri ? (
                <p className="text-[11px] text-muted-foreground break-all text-center">
                  Escaneie com seu app autenticador.
                </p>
              ) : null}
            </div>

            <form onSubmit={handleVerifyEnable} className="space-y-4">
              <div>
                <FieldLabel htmlFor="verifyTotpCode">
                  Digite o código de 6 dígitos do aplicativo
                </FieldLabel>
                <Input
                  id="verifyTotpCode"
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="000000"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2">
                <Button type="submit" disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Confirmar e ativar 2FA
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setStep("idle");
                    setQrDataUrl(null);
                  }}
                >
                  Cancelar
                </Button>
              </div>
            </form>
          </div>
        ) : null}

        {enabled && step === "idle" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <p className="text-sm text-emerald-950">
              Sua conta exige código TOTP a cada novo login.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStep("disable")}
            >
              Desativar 2FA
            </Button>
          </div>
        ) : null}

        {enabled && step === "disable" ? (
          <form onSubmit={handleDisable} className="max-w-md space-y-3">
            <div>
              <FieldLabel htmlFor="disable2faPassword">
                Digite sua senha para confirmar a desativação do 2FA
              </FieldLabel>
              <Input
                id="disable2faPassword"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" variant="danger" disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Confirmar desativação
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStep("idle");
                  setPassword("");
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>
        ) : null}
      </CardBody>
    </Card>
  );
}

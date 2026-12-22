"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import {
  AlertBanner,
  Button,
  Card,
  CardBody,
  CardHeader,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";

export default function VerifyTwoFactorPage() {
  const router = useRouter();
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          code: code.trim(),
          useBackupCode,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok) {
        setError(data.error || "Código inválido. Verifique e tente novamente.");
        setLoading(false);
        return;
      }

      router.push("/painel");
      router.refresh();
    } catch {
      setError("Erro ao validar o código de verificação.");
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2 text-primary mb-2">
          <KeyRound className="h-4 w-4" />
          <span className="text-xs font-semibold uppercase tracking-wide">
            Verificação em 2 etapas
          </span>
        </div>
        <h1 className="font-serif text-2xl font-semibold text-foreground">
          Confirme seu acesso
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {useBackupCode
            ? "Digite um dos seus códigos de recuperação (ex: XXXX-XXXX)."
            : "Digite o código de 6 dígitos gerado pelo seu aplicativo autenticador."}
        </p>
      </CardHeader>

      <CardBody>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

          <div>
            <FieldLabel htmlFor="code">
              {useBackupCode ? "Código de recuperação" : "Código TOTP (6 dígitos)"}
            </FieldLabel>
            <Input
              id="code"
              type="text"
              inputMode={useBackupCode ? "text" : "numeric"}
              autoComplete="one-time-code"
              required
              placeholder={useBackupCode ? "A1B2-C3D4" : "000000"}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? "Verificando..." : "Confirmar e entrar"}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => {
            setUseBackupCode((prev) => !prev);
            setCode("");
            setError(null);
          }}
          className="mt-4 w-full text-center text-xs font-medium text-primary hover:underline cursor-pointer"
        >
          {useBackupCode
            ? "Usar código do aplicativo autenticador"
            : "Perdi o acesso ao app — usar código de recuperação"}
        </button>
      </CardBody>
    </Card>
  );
}

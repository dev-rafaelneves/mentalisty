"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { confirmPasswordReset } from "firebase/auth";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
} from "lucide-react";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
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

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oobCode = searchParams.get("oobCode") ?? searchParams.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!oobCode) {
      setError("Código de redefinição ausente ou expirado.");
      return;
    }
    if (newPassword.length < 8) {
      setError("A nova senha deve ter no mínimo 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("As senhas não conferem.");
      return;
    }

    setLoading(true);
    try {
      await confirmPasswordReset(getFirebaseClientAuth(), oobCode, newPassword);
      setSuccess(true);
      setTimeout(() => router.push("/entrar"), 1500);
    } catch {
      setError("Código inválido ou expirado. Solicite um novo link.");
      setLoading(false);
    }
  }

  return (
    <Card className="shadow-[var(--shadow-elevated)]">
      <CardHeader className="pb-5">
        <Badge tone="sage" className="mb-3">
          <KeyRound className="h-3 w-3" />
          Nova Senha
        </Badge>
        <h1 className="font-serif text-3xl font-semibold tracking-[-0.02em] text-foreground">
          Definir nova senha
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Escolha uma senha forte com pelo menos 8 caracteres.
        </p>
      </CardHeader>

      <CardBody>
        {success ? (
          <AlertBanner tone="success" title="Senha atualizada">
            <span className="inline-flex items-center gap-1.5 mt-1">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Sua senha foi alterada com sucesso. Redirecionando para o login...
            </span>
          </AlertBanner>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

            <div>
              <FieldLabel htmlFor="newPassword">Nova senha</FieldLabel>
              <div className="relative">
                <Input
                  id="newPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className="pr-10"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="confirmPassword">
                Confirmar nova senha
              </FieldLabel>
              <Input
                id="confirmPassword"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {loading ? "Salvando..." : "Atualizar senha"}
            </Button>

            <p className="pt-4 border-t border-border/80 text-center text-sm text-muted-foreground">
              <Link
                href="/entrar"
                className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar para o login
              </Link>
            </p>
          </form>
        )}
      </CardBody>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground text-center py-8">
          Carregando...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}

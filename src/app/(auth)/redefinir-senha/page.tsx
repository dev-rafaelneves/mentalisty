"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  AlertBanner,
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
  const token = searchParams.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError("Token de redefinição ausente ou expirado.");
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
      const res = await authClient.resetPassword({
        newPassword,
        token,
      });

      if (res.error) {
        setError(res.error.message || "Token inválido ou expirado.");
        setLoading(false);
        return;
      }

      setSuccess(true);
      setTimeout(() => router.push("/entrar"), 1500);
    } catch {
      setError("Erro ao redefinir senha. Solicite um novo link.");
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <h1 className="font-serif text-2xl font-semibold text-foreground">
          Definir nova senha
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Escolha uma senha forte com pelo menos 8 caracteres.
        </p>
      </CardHeader>

      <CardBody>
        {success ? (
          <AlertBanner tone="success" title="Senha atualizada">
            Sua senha foi alterada com sucesso. Redirecionando para o login...
          </AlertBanner>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

            <div>
              <FieldLabel htmlFor="newPassword">Nova senha</FieldLabel>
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
              <FieldLabel htmlFor="confirmPassword">Confirmar nova senha</FieldLabel>
              <Input
                id="confirmPassword"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {loading ? "Salvando..." : "Atualizar senha"}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              <Link href="/entrar" className="font-medium text-primary hover:underline">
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
    <Suspense fallback={<div className="text-sm text-muted-foreground">Carregando...</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}

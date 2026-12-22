"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole } from "lucide-react";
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

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authClient.signIn.email({
        email: email.trim(),
        password,
      });

      if (res.error) {
        setError(
          res.error.message || "E-mail ou senha inválidos. Tente novamente.",
        );
        setLoading(false);
        return;
      }

      if ((res.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        router.push("/verificar-2fa");
        return;
      }

      router.push("/painel");
      router.refresh();
    } catch {
      setError("Não foi possível concluir o acesso. Tente novamente.");
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2 text-primary mb-2">
          <LockKeyhole className="h-4 w-4" />
          <span className="text-xs font-semibold uppercase tracking-wide">
            Acesso Profissional
          </span>
        </div>
        <h1 className="font-serif text-2xl font-semibold text-foreground">
          Entrar no Mentalisty
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Acesse seu consultório com segurança.
        </p>
      </CardHeader>

      <CardBody>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

          <div>
            <FieldLabel htmlFor="email">E-mail profissional</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="psi@seuconsultorio.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <FieldLabel htmlFor="password" className="mb-0">
                Senha
              </FieldLabel>
              <Link
                href="/esqueci-senha"
                className="text-xs font-medium text-primary hover:underline"
              >
                Esqueci minha senha
              </Link>
            </div>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? "Entrando..." : "Entrar"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Ainda não tem conta?{" "}
          <Link
            href="/cadastro"
            className="font-semibold text-primary hover:underline"
          >
            Criar conta no Beta
          </Link>
        </p>
      </CardBody>
    </Card>
  );
}

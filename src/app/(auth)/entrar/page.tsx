"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signInWithEmailAndPassword } from "firebase/auth";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import {
  AlertBanner,
  Button,
  Card,
  CardBody,
  CardHeader,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inactivityExpired = searchParams.get("motivo") === "inatividade";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const auth = getFirebaseClientAuth();
      await signInWithEmailAndPassword(auth, email.trim(), password);
      router.push("/painel");
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      if (
        code === "auth/invalid-credential" ||
        code === "auth/wrong-password" ||
        code === "auth/user-not-found"
      ) {
        setError("E-mail ou senha inválidos. Verifique e tente novamente.");
      } else if (code === "auth/too-many-requests") {
        setError("Muitas tentativas consecutivas. Aguarde alguns minutos.");
      } else {
        setError("Não foi possível concluir o acesso. Tente novamente.");
      }
      setLoading(false);
    }
  }

  return (
    <Card className="shadow-[var(--shadow-elevated)]">
      <CardHeader className="pb-5">
        <h1 className="font-serif text-3xl font-semibold tracking-[-0.02em] text-foreground">
          Entrar no Mentalisty
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Acesse seu consultório com segurança e continuidade.
        </p>
      </CardHeader>

      <CardBody>
        <form onSubmit={handleSubmit} className="space-y-4">
          {inactivityExpired ? (
            <AlertBanner
              tone="warning"
              title="Sessão encerrada por inatividade"
            >
              Por segurança e proteção do sigilo clínico, sua sessão foi
              encerrada automaticamente após 30 minutos sem atividade. Faça
              login novamente para continuar.
            </AlertBanner>
          ) : null}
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
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                minLength={8}
                className="pr-10"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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

          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? "Entrando..." : "Entrar no consultório"}
            {!loading ? <ArrowRight className="h-4 w-4" /> : null}
          </Button>
        </form>

        <p className="mt-6 pt-5 border-t border-border/80 text-center text-sm text-muted-foreground">
          Ainda não tem conta?{" "}
          <Link
            href="/cadastro"
            className="font-semibold text-primary hover:underline"
          >
            Criar conta gratuita
          </Link>
        </p>
      </CardBody>
    </Card>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="text-sm text-muted-foreground text-center py-8"
        >
          Carregando acesso...
        </div>
      }
    >
      <SignInForm />
    </Suspense>
  );
}

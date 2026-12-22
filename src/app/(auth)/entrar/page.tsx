"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword } from "firebase/auth";
import { Loader2, LockKeyhole } from "lucide-react";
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
      const modeRes = await fetch("/api/auth/mode");
      const { mode } = (await modeRes.json()) as { mode: "firebase" | "local" };

      if (mode === "local") {
        const res = await fetch("/api/auth/signin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          twoFactorRequired?: boolean;
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || "E-mail ou senha inválidos.");
          setLoading(false);
          return;
        }
        router.push(data.twoFactorRequired ? "/verificar-2fa" : "/painel");
        router.refresh();
        return;
      }

      const auth = getFirebaseClientAuth();
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password,
      );
      const idToken = await credential.user.getIdToken(true);

      const sessionRes = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const sessionData = (await sessionRes.json()) as {
        ok?: boolean;
        twoFactorRequired?: boolean;
        error?: string;
      };

      if (!sessionRes.ok) {
        setError(
          sessionData.error || "Não foi possível estabelecer sua sessão segura.",
        );
        setLoading(false);
        return;
      }

      router.push(sessionData.twoFactorRequired ? "/verificar-2fa" : "/painel");
      router.refresh();
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      if (
        code === "auth/invalid-credential" ||
        code === "auth/wrong-password" ||
        code === "auth/user-not-found"
      ) {
        setError("E-mail ou senha inválidos. Verifique e tente novamente.");
      } else {
        setError("Não foi possível concluir o acesso. Tente novamente.");
      }
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2 text-primary mb-2">
          <LockKeyhole className="h-4 w-4" />
          <span className="text-xs font-semibold uppercase tracking-wide">
            Acesso Profissional · Firebase Auth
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

"use client";

import { useState } from "react";
import Link from "next/link";
import { sendPasswordResetEmail } from "firebase/auth";
import { Loader2, MailCheck } from "lucide-react";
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

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const modeRes = await fetch("/api/auth/mode");
      const { mode } = (await modeRes.json()) as { mode: "firebase" | "local" };

      if (mode === "firebase") {
        await sendPasswordResetEmail(getFirebaseClientAuth(), email.trim(), {
          url: `${window.location.origin}/entrar`,
        });
      }

      setSent(true);
    } catch {
      setError("Erro ao solicitar redefinição. Verifique o e-mail e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <h1 className="font-serif text-2xl font-semibold text-foreground">
          Recuperar senha
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Informe seu e-mail para receber o link seguro do Firebase Auth.
        </p>
      </CardHeader>

      <CardBody>
        {sent ? (
          <div className="space-y-4">
            <AlertBanner tone="success" title="Solicitação enviada">
              <div className="flex items-start gap-2 mt-1">
                <MailCheck className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Se existir uma conta para <strong>{email}</strong>, enviamos as
                  instruções de redefinição de senha.
                </span>
              </div>
            </AlertBanner>
            <Link href="/entrar" className="block">
              <Button variant="outline" className="w-full">
                Voltar para o login
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

            <div>
              <FieldLabel htmlFor="email">E-mail cadastrado</FieldLabel>
              <Input
                id="email"
                type="email"
                required
                placeholder="psi@seuconsultorio.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {loading ? "Enviando..." : "Enviar link de redefinição"}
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

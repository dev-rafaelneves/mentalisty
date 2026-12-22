"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
} from "firebase/auth";
import { Loader2, Sparkles } from "lucide-react";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";
import {
  AlertBanner,
  Button,
  Card,
  CardBody,
  CardHeader,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";

export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("As senhas não conferem.");
      return;
    }

    setLoading(true);
    try {
      const auth = getFirebaseClientAuth();
      const credential = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password,
      );
      await updateProfile(credential.user, { displayName: name.trim() });
      sendEmailVerification(credential.user).catch(() => {});

      await ensurePersonalOrganizationForUser({
        userId: credential.user.uid,
        userName: name.trim(),
        userEmail: email.trim(),
        emailVerified: credential.user.emailVerified,
      });

      router.push("/onboarding");
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      if (code === "auth/email-already-in-use") {
        setError("Este e-mail já possui uma conta cadastrada.");
      } else if (code === "auth/weak-password") {
        setError("Escolha uma senha mais forte (mínimo 8 caracteres).");
      } else {
        setError("Erro inesperado ao criar conta. Tente novamente.");
      }
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2 text-primary mb-2">
          <Sparkles className="h-4 w-4" />
          <span className="text-xs font-semibold uppercase tracking-wide">
            Beta Fechado · Sem cartão
          </span>
        </div>
        <h1 className="font-serif text-2xl font-semibold text-foreground">
          Criar conta no Mentalisty
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Seu consultório individual será provisionado automaticamente ao finalizar.
        </p>
      </CardHeader>

      <CardBody>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

          <div>
            <FieldLabel htmlFor="name">Nome completo</FieldLabel>
            <Input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              placeholder="Ex: Dra. Helena Vasconcelos"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <FieldLabel htmlFor="email">E-mail profissional</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="helena@consultorio.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <FieldLabel htmlFor="password">Senha (mínimo 8 caracteres)</FieldLabel>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div>
            <FieldLabel htmlFor="confirmPassword">Confirmar senha</FieldLabel>
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? "Criando consultório..." : "Criar minha conta"}
          </Button>

          <p className="text-[11px] text-center text-muted-foreground leading-relaxed">
            Ao criar sua conta, você concorda com nossos{" "}
            <Link href="/termos" className="text-primary hover:underline">
              Termos de Uso
            </Link>{" "}
            e nossa{" "}
            <Link href="/privacidade" className="text-primary hover:underline">
              Política de Privacidade (LGPD)
            </Link>
            .
          </p>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Já possui conta?{" "}
          <Link
            href="/entrar"
            className="font-semibold text-primary hover:underline"
          >
            Entrar
          </Link>
        </p>
      </CardBody>
    </Card>
  );
}

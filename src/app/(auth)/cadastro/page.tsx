"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
} from "firebase/auth";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { LEGAL_DOCUMENTS_VERSION } from "@/lib/legal-operator";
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
  const [showPassword, setShowPassword] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const passwordLongEnough = password.length >= 8;
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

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
    if (!legalAccepted) {
      setError(
        "É obrigatório ler e aceitar os Termos de Uso, a Política de Privacidade (LGPD) e o DPA para criar sua conta.",
      );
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
        legalConsent: {
          acceptedAt: new Date().toISOString(),
          termsVersion: LEGAL_DOCUMENTS_VERSION.terms,
          privacyVersion: LEGAL_DOCUMENTS_VERSION.privacy,
          dpaVersion: LEGAL_DOCUMENTS_VERSION.dpa,
        },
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
    <Card className="shadow-[var(--shadow-elevated)]">
      <CardHeader className="pb-5">
        <h1 className="font-serif text-3xl font-semibold tracking-[-0.02em] text-foreground">
          Criar sua conta
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Seu consultório individual nasce isolado e pronto para atendimento ao
          finalizar.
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
            <FieldLabel htmlFor="password">Senha</FieldLabel>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                className="pr-10"
                placeholder="Mínimo de 8 caracteres"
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
            <p
              className={`mt-1.5 text-[11px] inline-flex items-center gap-1 ${
                passwordLongEnough ? "text-success" : "text-muted-foreground"
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              Mínimo de 8 caracteres
            </p>
          </div>

          <div>
            <FieldLabel htmlFor="confirmPassword">Confirmar senha</FieldLabel>
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            {confirmPassword.length > 0 ? (
              <p
                className={`mt-1.5 text-[11px] inline-flex items-center gap-1 ${
                  passwordsMatch ? "text-success" : "text-danger"
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                {passwordsMatch
                  ? "As senhas coincidem"
                  : "As senhas ainda não coincidem"}
              </p>
            ) : null}
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-muted/40 p-3 cursor-pointer">
            <input
              id="legalAccepted"
              type="checkbox"
              required
              checked={legalAccepted}
              onChange={(e) => setLegalAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0"
            />
            <span className="text-xs text-foreground leading-relaxed">
              Li e concordo com os{" "}
              <Link
                href="/termos"
                target="_blank"
                className="font-medium text-primary hover:underline"
              >
                Termos de Uso (v{LEGAL_DOCUMENTS_VERSION.terms})
              </Link>
              , a{" "}
              <Link
                href="/privacidade"
                target="_blank"
                className="font-medium text-primary hover:underline"
              >
                Política de Privacidade (v{LEGAL_DOCUMENTS_VERSION.privacy})
              </Link>{" "}
              e o{" "}
              <Link
                href="/privacidade#dpa"
                target="_blank"
                className="font-medium text-primary hover:underline"
              >
                Acordo de Processamento de Dados — DPA (v{LEGAL_DOCUMENTS_VERSION.dpa})
              </Link>{" "}
              como Controlador LGPD, declarando atuar sob sigilo profissional (CFP). *
            </span>
          </label>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={loading || !legalAccepted}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? "Criando consultório..." : "Criar meu consultório"}
            {!loading ? <ArrowRight className="h-4 w-4" /> : null}
          </Button>
        </form>

        <p className="mt-6 pt-5 border-t border-border/80 text-center text-sm text-muted-foreground">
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

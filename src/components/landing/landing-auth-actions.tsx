"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/primitives";

export function LandingHeaderAuthButtons() {
  const { firebaseUser, loading } = useAuth();

  if (!loading && firebaseUser) {
    return (
      <Link href="/painel">
        <Button size="sm">
          Abrir painel
          <ArrowRight className="h-4 w-4" />
        </Button>
      </Link>
    );
  }

  return (
    <>
      <Link href="/entrar">
        <Button variant="ghost" size="sm">
          Entrar
        </Button>
      </Link>
      <Link href="/cadastro">
        <Button size="sm">Criar conta grátis</Button>
      </Link>
    </>
  );
}

export function LandingPrimaryCtaButton({
  loggedOutLabel = "Criar meu consultório gratuito",
  loggedInLabel = "Abrir meu consultório",
}: {
  loggedOutLabel?: string;
  loggedInLabel?: string;
}) {
  const { firebaseUser } = useAuth();

  return (
    <Link href={firebaseUser ? "/painel" : "/cadastro"}>
      <Button size="lg">
        {firebaseUser ? loggedInLabel : loggedOutLabel}
        <ArrowRight className="h-4 w-4" />
      </Button>
    </Link>
  );
}

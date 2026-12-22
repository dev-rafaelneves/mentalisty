"use client";

import { ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-2">
      <aside className="hidden lg:flex flex-col justify-between bg-primary p-12 text-primary-foreground">
        <BrandLogo
          href="/"
          className="text-primary-foreground [&_span]:text-primary-foreground"
        />
        <div className="max-w-md space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium">
            <ShieldCheck className="h-3.5 w-3.5" />
            Isolamento Multi-Tenant · LGPD &amp; CFP
          </div>
          <h2 className="font-serif text-3xl font-semibold leading-tight">
            Um espaço calmo e seguro para cuidar da sua prática clínica.
          </h2>
          <p className="text-sm text-primary-foreground/80 leading-relaxed">
            Cada consultório nasce isolado por Firestore Security Rules rigorosas,
            com guarda mínima legal e trilha de auditoria imutável desde o primeiro dia.
          </p>
        </div>
        <p className="text-xs text-primary-foreground/65">
          Mentalisty · Resoluções CFP nº 01/2009 e nº 06/2019
        </p>
      </aside>

      <main className="flex flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo href="/" />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

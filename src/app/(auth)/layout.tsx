"use client";

import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  FileLock2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { SkipToContentLink } from "@/components/ui/primitives";

const MANIFESTO_POINTS = [
  {
    icon: Lock,
    title: "Prontuário imutável com SHA-256",
    text: "Evoluções finalizadas travadas no servidor com CRP e adendos cronológicos (CFP Res. nº 01/2009).",
  },
  {
    icon: FileLock2,
    title: "Anotações Privadas isoladas por UID",
    text: "Registro Documental em coleção física separada — nunca incluído em exportações.",
  },
  {
    icon: CheckCircle2,
    title: "Agenda, Pix e Receita Saúde integrados",
    text: "Menos planilhas e mais presença clínica no desktop ou no celular.",
  },
];

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-12 bg-background text-foreground">
      <SkipToContentLink />
      {/* Editorial Deep Eucalyptus Brand Column */}
      <aside className="relative hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#1f4e42] via-[#163a31] to-[#0f251f] p-11 xl:p-14 text-[#f6f9f7]">
        {/* Subtle warm terracotta & sage atmospheric glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#df9c6e]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#52ad8f]/15 blur-3xl"
        />

        <div className="relative z-10">
          <BrandLogo href="/" tone="inverted" />
        </div>

        <div className="relative z-10 max-w-md space-y-6 my-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-medium text-[#f2c8a8] ring-1 ring-white/15">
            <ShieldCheck className="h-3.5 w-3.5" />
            Consultório Isolado · LGPD &amp; CFP
          </div>

          <h2 className="font-serif text-3xl xl:text-[34px] font-semibold leading-[1.15] tracking-[-0.02em] text-white">
            Um espaço <span className="italic text-[#f2c8a8]">sereno</span> e
            seguro para cuidar da sua prática clínica.
          </h2>

          <p className="text-sm text-white/75 leading-relaxed">
            Cada consultório nasce isolado por regras rigorosas no Google Cloud
            Firestore, com guarda mínima de 5 anos e trilha de auditoria
            imutável desde o primeiro acesso.
          </p>

          <div className="space-y-3.5 pt-2">
            {MANIFESTO_POINTS.map((point) => {
              const Icon = point.icon;
              return (
                <div key={point.title} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#f2c8a8] ring-1 ring-white/12">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {point.title}
                    </p>
                    <p className="text-xs text-white/70 leading-relaxed mt-0.5">
                      {point.text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-4 border-t border-white/12 pt-5 text-[11px] text-white/75">
          <span>Mentalisty · CFP Res. 01/2009 e 06/2019</span>
          <div className="flex items-center gap-3">
            <Link href="/privacidade" className="hover:text-white transition-colors">
              Privacidade
            </Link>
            <Link href="/termos" className="hover:text-white transition-colors">
              Termos
            </Link>
          </div>
        </div>
      </aside>

      {/* Editorial Form Column */}
      <div className="lg:col-span-7 xl:col-span-7 flex flex-col bg-editorial-atmosphere">
        <header className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="lg:hidden">
            <BrandLogo href="/" />
          </div>
          <Link
            href="/"
            className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para a página inicial
          </Link>
          <ThemeToggle variant="icon" />
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 flex flex-col justify-center px-4 py-8 sm:px-8 focus:outline-none"
        >
          <div className="mx-auto w-full max-w-md">{children}</div>
        </main>

        <footer className="lg:hidden px-4 py-5 text-center text-[11px] text-muted-foreground space-x-3">
          <Link href="/privacidade" className="hover:text-foreground">
            Privacidade (LGPD)
          </Link>
          <span>·</span>
          <Link href="/termos" className="hover:text-foreground">
            Termos de Uso
          </Link>
        </footer>
      </div>
    </div>
  );
}

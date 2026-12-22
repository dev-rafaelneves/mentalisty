"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  FileJson2,
  FileLock2,
  Lock,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { BrandLogo } from "@/components/brand-logo";
import { ProductShowcase } from "@/components/landing/product-showcase";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge, Button, Card, CardBody } from "@/components/ui/primitives";

const STEPS = [
  {
    number: "01",
    title: "Configure seu consultório em minutos",
    description:
      "Informe seu CRP, valor padrão de sessão, chave Pix e templates de WhatsApp. Seu consultório nasce isolado e pronto para atender.",
  },
  {
    number: "02",
    title: "Envie a anamnese e organize a semana",
    description:
      "Compartilhe o link único de pré-cadastro com aceite LGPD pelo celular do paciente e agende sessões avulsas, semanais ou quinzenais.",
  },
  {
    number: "03",
    title: "Evolua com sigilo e feche o mês sem planilhas",
    description:
      "Trave evoluções oficiais com carimbo CFP + SHA-256, mantenha notas privadas separadas e exporte o CSV pronto para o Receita Saúde.",
  },
];

const SECURITY_PILLARS = [
  {
    icon: FileLock2,
    title: "Prontuário vs. Notas Privadas",
    text: "Separação física entre clinical_evolutions (CFP Res. 01/2009) e private_notes (restrita ao seu UID nas regras do banco e excluída de qualquer PDF).",
  },
  {
    icon: Lock,
    title: "Imutabilidade com SHA-256",
    text: "Evoluções finalizadas ficam travadas no servidor com carimbo de data/hora, CRP e hash criptográfico verificável — alterações entram como adendos datados.",
  },
  {
    icon: ShieldCheck,
    title: "Guarda de 5 Anos & LGPD",
    text: "Exclusão física bloqueada nas regras de segurança, link público de anamnese de uso único (no-store) e trilha de auditoria append-only sem dados clínicos.",
  },
  {
    icon: FileJson2,
    title: "Portabilidade & Backup JSON",
    text: "Seus dados pertencem ao seu consultório. Exporte a qualquer momento um backup completo em JSON com checksum SHA-256 verificado.",
  },
];

export default function HomePage() {
  const { firebaseUser, loading } = useAuth();

  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground">
      {/* Editorial Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <BrandLogo href="/" />

          <nav
            aria-label="Seções da página inicial"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground"
          >
            <a href="#produto" className="hover:text-foreground transition-colors">
              Produto
            </a>
            <a href="#como-funciona" className="hover:text-foreground transition-colors">
              Como funciona
            </a>
            <a href="#sigilo" className="hover:text-foreground transition-colors">
              CFP &amp; LGPD
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle variant="icon" />
            {!loading && firebaseUser ? (
              <Link href="/painel">
                <Button size="sm">
                  Abrir painel
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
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
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Editorial Hero Section */}
        <section className="relative overflow-hidden bg-editorial-atmosphere border-b border-border/70">
          <div className="mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 sm:pt-22 sm:pb-24">
            <div className="mx-auto max-w-3xl text-center">
              <Badge tone="terracotta" className="mb-6 px-3.5 py-1">
                <Sparkles className="h-3.5 w-3.5" />
                Mentalisty v1.0 · Feito para Psicólogos Autônomos
              </Badge>

              <h1 className="font-serif text-4xl font-semibold tracking-[-0.025em] text-foreground sm:text-5xl lg:text-[56px] leading-[1.08]">
                Seu consultório organizado,{" "}
                <span className="italic text-primary">sereno</span> e protegido
                pelo sigilo que a Psicologia exige.
              </h1>

              <p className="mt-6 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
                Agenda recorrente, anamnese pública LGPD sem login de paciente,
                prontuário aderente à Resolução CFP nº 01/2009 e controle
                financeiro pronto para o Receita Saúde — tudo em um único
                espaço calmo, rápido e gratuito para começar.
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <Link href={firebaseUser ? "/painel" : "/cadastro"}>
                  <Button size="lg">
                    {firebaseUser
                      ? "Abrir meu consultório"
                      : "Criar meu consultório gratuito"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a href="#produto">
                  <Button variant="outline" size="lg">
                    Ver o sistema por dentro
                  </Button>
                </a>
              </div>

              {/* Compact Trust Bar */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  CFP Res. nº 01/2009 e nº 06/2019
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  LGPD &amp; Termo de Consentimento
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  Exportação Receita Saúde (CSV)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  Modo Claro &amp; Escuro Noturno
                </span>
              </div>
            </div>

            {/* Interactive Product Showcase */}
            <div id="produto" className="mt-14 sm:mt-16 scroll-mt-24">
              <ProductShowcase />
            </div>
          </div>
        </section>

        {/* Core Pillars Grid */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-22">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
              Essencial sem ruído
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
              Quatro pilares construídos para a rotina real da clínica
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardBody className="pt-6 space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <CalendarCheck2 className="h-5 w-5" />
                </div>
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  Agenda Recorrente
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Visões Dia, Semana e Mês, sessões semanais ou quinzenais,
                  falta cobrada vs. isenta e lembrete rápido no WhatsApp.
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="pt-6 space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <FileLock2 className="h-5 w-5" />
                </div>
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  Prontuário CFP
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Autosave em rascunho, travamento imutável com CRP e SHA-256,
                  adendos datados e Anotações Privadas fisicamente separadas.
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="pt-6 space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <Wallet className="h-5 w-5" />
                </div>
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  Financeiro &amp; Pix
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Cobrança automática por sessão ou pacote mensal, envio de Pix
                  em 1 clique e tabela pronta para o Receita Saúde.
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="pt-6 space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-terracotta-soft text-terracotta-foreground">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  Documentos PDF
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Prontuário Psicológico (sem notas privadas), Declaração de
                  Comparecimento (Res. CFP 06/2019) e Recibo Simples em 1 clique.
                </p>
              </CardBody>
            </Card>
          </div>
        </section>

        {/* 3-Step Workflow */}
        <section
          id="como-funciona"
          className="border-y border-border/70 bg-surface-muted/45 scroll-mt-20"
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-22">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                Fluxo leve no desktop e no celular
              </p>
              <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
                Do primeiro cadastro ao Receita Saúde em 3 passos
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {STEPS.map((step) => (
                <Card key={step.number} className="bg-surface">
                  <CardBody className="pt-6 space-y-3">
                    <span className="font-serif text-3xl font-semibold text-terracotta">
                      {step.number}
                    </span>
                    <h3 className="font-serif text-xl font-semibold text-foreground">
                      {step.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {step.description}
                    </p>
                  </CardBody>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Deep Eucalyptus Security & CFP Architecture Section */}
        <section id="sigilo" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-22 scroll-mt-20">
          <div className="rounded-3xl bg-gradient-to-br from-[#1d4a3e] to-[#112c24] dark:from-[#16332b] dark:to-[#0d1d18] p-7 sm:p-12 text-[#f6f9f7] shadow-[var(--shadow-elevated)] border border-white/10">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-medium text-[#f2c8a8] ring-1 ring-white/15">
                <ShieldCheck className="h-3.5 w-3.5" />
                Arquitetura Ética e Legal
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-white">
                Sigilo não é discurso — é regra aplicada no banco de dados
              </h2>
              <p className="text-sm sm:text-base text-white/75 leading-relaxed">
                Cada consultório opera isolado sob regras rigorosas de segurança
                no Google Cloud Firestore, respeitando a LGPD e as resoluções do
                Conselho Federal de Psicologia.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2">
              {SECURITY_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl bg-white/7 p-5 ring-1 ring-white/12 space-y-2.5"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-[#f2c8a8]">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <h3 className="font-serif text-lg font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                      {item.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final Launch CTA */}
        <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6 text-center">
          <Card className="bg-editorial-atmosphere border-primary/20">
            <CardBody className="py-12 px-6 sm:px-10 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
                Comece hoje, sem cartão de crédito
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
                Mais presença nas sessões, menos burocracia depois delas.
              </h2>
              <p className="mx-auto max-w-xl text-sm sm:text-base text-muted-foreground leading-relaxed">
                Crie sua conta gratuita agora e configure seu consultório no
                Mentalisty v1.0 em menos de 5 minutos.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <Link href={firebaseUser ? "/painel" : "/cadastro"}>
                  <Button size="lg">
                    {firebaseUser ? "Ir para o meu Painel" : "Criar minha conta gratuita"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/privacidade">
                  <Button variant="outline" size="lg">
                    Ler Política LGPD
                  </Button>
                </Link>
              </div>
            </CardBody>
          </Card>
        </section>
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-border/80 bg-surface/70">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-col items-center sm:items-start gap-2">
            <BrandLogo href="/" />
            <p className="text-xs text-muted-foreground">
              Gestão clínica e financeira sob LGPD e Resoluções CFP nº 01/2009 e nº 06/2019.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-muted-foreground">
            <Link href="/entrar" className="hover:text-foreground transition-colors">
              Entrar
            </Link>
            <Link href="/cadastro" className="hover:text-foreground transition-colors">
              Criar conta
            </Link>
            <Link href="/privacidade" className="hover:text-foreground transition-colors">
              Política de Privacidade
            </Link>
            <Link href="/termos" className="hover:text-foreground transition-colors">
              Termos de Uso
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

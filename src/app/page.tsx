import Link from "next/link";
import {
  Activity,
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  FileJson2,
  FileLock2,
  FileSignature,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import {
  LandingHeaderAuthButtons,
  LandingPrimaryCtaButton,
} from "@/components/landing/landing-auth-actions";
import { ProductShowcase } from "@/components/landing/product-showcase";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge, Button, Card, CardBody, SkipToContentLink } from "@/components/ui/primitives";
import { getSiteUrl } from "@/lib/site-url";

const PLATFORM_PILLARS = [
  {
    icon: CalendarCheck2,
    tone: "sage" as const,
    title: "Agenda, Bloqueios & .ics CFP",
    description:
      "Visões Dia, Semana e Mês, recorrência semanal/quinzenal, bloqueios de férias/almoço e exportação .ics para Google e Apple Calendar usando iniciais sigilosas (M.S.).",
  },
  {
    icon: FileLock2,
    tone: "sage" as const,
    title: "Prontuário CFP & Modelos",
    description:
      "Editor de modelos de Anamnese por público e templates de Evolução (SOAP, TCC, Psicanálise). Travamento imutável com CRP + SHA-256 e Notas Privadas separadas.",
  },
  {
    icon: Activity,
    tone: "sage" as const,
    title: "Escalas PHQ-9, GAD-7 & DASS-21",
    description:
      "Aplicação em sessão ou via link público seguro de uso único, pontuação automática, alerta ético para item 9 do PHQ-9 e gráfico longitudinal na ficha do paciente.",
  },
  {
    icon: FileSignature,
    tone: "terracotta" as const,
    title: "Contrato Digital & Docs CFP",
    description:
      "Contrato Terapêutico personalizável com assinatura LGPD + SHA-256 e gerador guiado de Declaração, Atestado (Art. 10), Relatório (Art. 11), Laudo (Art. 13) e Parecer (Art. 14).",
  },
  {
    icon: Wallet,
    tone: "sage" as const,
    title: "Financeiro, Livro-Caixa & IRPF",
    description:
      "Pacotes, cobrança Pix via WhatsApp em 1 clique, apoio ao Receita Saúde (CSV), Livro-Caixa com despesas fixas em 1 clique e Resumo Anual em PDF para o contador.",
  },
  {
    icon: BarChart3,
    tone: "terracotta" as const,
    title: "Indicadores & App Instalável (PWA)",
    description:
      "Gráficos de Receita × Despesas (6 e 12 meses), comparecimento, ticket médio, ocupação semanal, alerta de pacientes sem sessão e PWA instalável no celular.",
  },
];

const STEPS = [
  {
    number: "01",
    title: "Configure seu consultório em minutos",
    description:
      "Informe seu CRP, valor padrão de sessão, chave Pix, modelos de anamnese/evolução e cláusulas do seu Contrato Terapêutico.",
  },
  {
    number: "02",
    title: "Envie anamnese, contrato e escalas pelo celular",
    description:
      "Compartilhe links únicos sem login para o paciente preencher cadastro, aceite LGPD, assinar o contrato e responder escalas de acompanhamento.",
  },
  {
    number: "03",
    title: "Evolua com sigilo e feche o mês sem planilhas",
    description:
      "Trave evoluções e documentos CFP com SHA-256, acompanhe indicadores clínicos e exporte Receita Saúde + Relatório Anual IRPF em 1 clique.",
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
    text: "Evoluções, Contratos assinados e Documentos CFP (Art. 10 a 14) ficam travados no banco com carimbo de data/hora, CRP e hash criptográfico verificável.",
  },
  {
    icon: ShieldCheck,
    title: "Guarda de 5 Anos, LGPD & PWA Seguro",
    text: "Exclusão física bloqueada nas regras de segurança, links públicos de uso único (no-store) e Service Worker estritamente estático — nunca faz cache de dados clínicos.",
  },
  {
    icon: FileJson2,
    title: "Portabilidade & Backup JSON",
    text: "Seus dados pertencem ao seu consultório. Exporte a qualquer momento um backup completo em JSON com checksum SHA-256 e revise a trilha de auditoria.",
  },
];

const FAQ_ITEMS = [
  {
    question:
      "O Mentalisty atende às Resoluções CFP nº 01/2009 e nº 06/2019?",
    answer:
      "Sim. O Prontuário Psicológico fica fisicamente separado das Anotações Privadas (Registro Documental), trava evoluções finalizadas com carimbo de CRP + hash SHA-256, impede exclusão física para respeitar a guarda mínima de 5 anos e oferece modelos guiados para Declaração (Art. 9º), Atestado (Art. 10), Relatório (Art. 11), Laudo (Art. 13) e Parecer Psicológico (Art. 14).",
  },
  {
    question: "Preciso pagar ou cadastrar cartão de crédito para começar?",
    answer:
      "Não. Você pode criar seu consultório gratuitamente, sem cartão de crédito e sem limite de tempo para testar toda a rotina clínica, agenda, prontuário, escalas, contrato digital e controle financeiro.",
  },
  {
    question: "Meu paciente precisa criar conta para preencher a anamnese ou assinar o contrato?",
    answer:
      "Não. Você gera links públicos de uso único e com prazo de validade para Anamnese + LGPD, Contrato Terapêutico Digital (inclusive encadeados no mesmo fluxo) e Escalas (PHQ-9, GAD-7, DASS-21). O paciente abre direto no celular, preenche com segurança e os dados entram automaticamente na sua ficha privada.",
  },
  {
    question: "Como funciona o apoio ao Receita Saúde, Livro-Caixa e IRPF?",
    answer:
      "Os recebimentos confirmados são organizados em regime de caixa com CPF do pagador e do beneficiário separados, prontos para exportar em CSV ou copiar para o Receita Saúde. No Livro-Caixa, você registra despesas dedutíveis por categoria do Carnê-Leão, repete despesas fixas com 1 clique e gera o Relatório Anual consolidado (12 meses) em CSV e PDF editorial para o contador.",
  },
  {
    question: "As escalas PHQ-9, GAD-7 e DASS-21 substituem testes do SATEPSI?",
    answer:
      "Não. PHQ-9, GAD-7 e DASS-21 são instrumentos de domínio público amplamente utilizados para rastreio e acompanhamento longitudinal da evolução clínica, não restritos ao SATEPSI. Eles apoiam o monitoramento terapêutico e nunca substituem a avaliação diagnóstica do psicólogo.",
  },
  {
    question: "Posso usar no celular como aplicativo e manter o sigilo dos pacientes?",
    answer:
      "Sim. O Mentalisty é um PWA instalável no Android e no iPhone (Safari) com layout adaptado para toque. Por rigor LGPD, o Service Worker armazena apenas ícones e arquivos estáticos da interface — nunca faz cache de dados clínicos, prontuários ou links de pacientes.",
  },
];

export default function HomePage() {
  const siteUrl = getSiteUrl();

  const softwareJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Mentalisty",
    applicationCategory: "HealthApplication",
    operatingSystem: "Web, Android, iOS (PWA)",
    url: siteUrl,
    inLanguage: "pt-BR",
    description:
      "Plataforma de gestão clínica e financeira para psicólogos autônomos sob CFP e LGPD: agenda com bloqueios e .ics, prontuário imutável SHA-256, contrato terapêutico digital, escalas PHQ-9/GAD-7/DASS-21, documentos CFP, Livro-Caixa e Receita Saúde.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "BRL",
    },
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground">
      <SkipToContentLink />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      {/* Editorial Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <BrandLogo href="/" />

          <nav
            aria-label="Seções da página inicial"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground"
          >
            <a
              href="#produto"
              className="hover:text-foreground transition-colors"
            >
              Produto
            </a>
            <a
              href="#recursos"
              className="hover:text-foreground transition-colors"
            >
              Recursos
            </a>
            <a
              href="#sigilo"
              className="hover:text-foreground transition-colors"
            >
              CFP &amp; LGPD
            </a>
            <a href="#faq" className="hover:text-foreground transition-colors">
              Dúvidas
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle variant="icon" />
            <LandingHeaderAuthButtons />
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* Editorial Hero Section */}
        <section className="relative overflow-hidden bg-editorial-atmosphere border-b border-border/70">
          <div className="mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 sm:pt-22 sm:pb-24">
            <div className="mx-auto max-w-3xl text-center">
              <Badge tone="terracotta" className="mb-6 px-3.5 py-1">
                <Sparkles className="h-3.5 w-3.5" />
                Gestão Clínica Completa para Psicólogos Autônomos
              </Badge>

              <h1 className="font-serif text-4xl font-semibold tracking-[-0.025em] text-foreground sm:text-5xl lg:text-[56px] leading-[1.08]">
                Seu consultório organizado,{" "}
                <span className="italic text-primary">sereno</span> e protegido
                pelo sigilo que a Psicologia exige.
              </h1>

              <p className="mt-6 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
                Agenda com bloqueios e .ics sigiloso, prontuário CFP imutável,
                contrato terapêutico digital, escalas PHQ-9/GAD-7/DASS-21,
                documentos CFP em PDF e financeiro completo com Livro-Caixa e
                Receita Saúde — gratuito para começar.
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <LandingPrimaryCtaButton />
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
                  Contrato Digital &amp; LGPD (SHA-256)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  Livro-Caixa, Receita Saúde &amp; IRPF
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-primary" />
                  PWA Instalável (Android &amp; iPhone)
                </span>
              </div>
            </div>

            {/* Interactive Product Showcase */}
            <div id="produto" className="mt-14 sm:mt-16 scroll-mt-24">
              <ProductShowcase />
            </div>
          </div>
        </section>

        {/* Complete 6-Pillar Platform Grid */}
        <section
          id="recursos"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-22 scroll-mt-20"
        >
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
              Tudo o que a clínica precisa, sem ruído
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
              Seis pilares desenhados para a rotina real do consultório
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PLATFORM_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <Card key={pillar.title}>
                  <CardBody className="pt-6 space-y-3">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        pillar.tone === "terracotta"
                          ? "bg-terracotta-soft text-terracotta-foreground"
                          : "bg-accent text-accent-foreground"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-serif text-lg font-semibold text-foreground">
                      {pillar.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {pillar.description}
                    </p>
                  </CardBody>
                </Card>
              );
            })}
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
                Do primeiro atendimento ao fechamento anual em 3 passos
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
        <section
          id="sigilo"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-22 scroll-mt-20"
        >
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

        {/* Structured FAQ Section (Accessible native details + FAQPage JSON-LD) */}
        <section
          id="faq"
          className="mx-auto max-w-4xl px-4 pb-16 sm:px-6 sm:pb-20 scroll-mt-20"
        >
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              Perguntas Frequentes
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
              Dúvidas comuns de psicólogos
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item) => (
              <details
                key={item.question}
                className="group rounded-2xl border border-border bg-surface p-5 shadow-2xs transition-colors open:border-primary/30"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-serif text-base sm:text-lg font-semibold text-foreground marker:content-none">
                  <span>{item.question}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 group-open:text-primary" />
                </summary>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed border-t border-border/60 pt-3">
                  {item.answer}
                </p>
              </details>
            ))}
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
                Mentalisty em menos de 5 minutos.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <LandingPrimaryCtaButton
                  loggedOutLabel="Criar minha conta gratuita"
                  loggedInLabel="Ir para o meu Painel"
                />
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
              Gestão clínica e financeira sob LGPD e Resoluções CFP nº 01/2009 e
              nº 06/2019.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-muted-foreground">
            <Link
              href="/entrar"
              className="hover:text-foreground transition-colors"
            >
              Entrar
            </Link>
            <Link
              href="/cadastro"
              className="hover:text-foreground transition-colors"
            >
              Criar conta
            </Link>
            <Link
              href="/privacidade"
              className="hover:text-foreground transition-colors"
            >
              Política de Privacidade
            </Link>
            <Link
              href="/termos"
              className="hover:text-foreground transition-colors"
            >
              Termos de Uso
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

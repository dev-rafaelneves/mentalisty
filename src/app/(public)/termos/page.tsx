import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge, Card, CardBody, SkipToContentLink } from "@/components/ui/primitives";

const SECTIONS = [
  { id: "objeto", label: "1. Objeto & Elegibilidade" },
  { id: "responsabilidade", label: "2. Ética & Fiscal" },
  { id: "planos", label: "3. Planos & Evolução" },
  { id: "portabilidade", label: "4. Portabilidade & Backup" },
  { id: "uso", label: "5. Uso Adequado" },
];

export default function TermsOfUsePage() {
  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground">
      <SkipToContentLink />
      <header className="border-b border-border/80 bg-surface/90 backdrop-blur-md sticky top-0 z-20">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <div className="flex items-center gap-2.5">
            <ThemeToggle variant="icon" />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao início
            </Link>
          </div>
        </div>
      </header>

      <div className="border-b border-border/70 bg-editorial-atmosphere">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-3">
          <Badge tone="terracotta">
            <FileText className="h-3.5 w-3.5" />
            Mentalisty · Psicologia Clínica · Condições de Uso
          </Badge>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
            Termos de Uso
          </h1>
          <p className="text-sm text-muted-foreground">
            Mentalisty · Psicologia Clínica · Atualizados em Dezembro de 2026
          </p>

          <div className="pt-2 flex flex-wrap gap-1.5">
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="rounded-full border border-border bg-surface/80 px-3 py-1 text-xs font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors"
              >
                {s.label}
              </a>
            ))}
          </div>
        </div>
      </div>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 space-y-6 focus:outline-none"
      >
        <Card>
          <CardBody className="pt-7 space-y-8 text-sm text-foreground/90 leading-relaxed">
            <section id="objeto" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                1. Objeto e Elegibilidade
              </h2>
              <p>
                O <strong>Mentalisty</strong> é um sistema web de gestão clínica
                e financeira voltado a psicólogos(as) devidamente inscritos(as)
                no Conselho Regional de Psicologia (CRP). Ao criar uma conta, o
                profissional declara estar habilitado para o exercício da
                Psicologia e responsabiliza-se pela veracidade das informações
                cadastrais e profissionais fornecidas.
              </p>
            </section>

            <section id="responsabilidade" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                2. Responsabilidade Clínica, Ética e Fiscal
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  O conteúdo inserido em anamneses, evoluções do Prontuário
                  Psicológico, adendos, Anotações Privadas, Contrato Terapêutico
                  Digital e Documentos CFP (Declaração, Atestado, Relatório,
                  Laudo e Parecer — Resolução CFP nº 06/2019) é de
                  responsabilidade exclusiva do profissional autor.
                </li>
                <li>
                  As escalas clínicas disponíveis na plataforma (
                  <strong>PHQ-9</strong>, <strong>GAD-7</strong> e{" "}
                  <strong>DASS-21</strong>) são instrumentos de domínio público
                  para rastreio e acompanhamento longitudinal, não restritos ao
                  SATEPSI; seus escores auxiliam o acompanhamento terapêutico e{" "}
                  <strong>não substituem a avaliação diagnóstica</strong> nem o
                  manejo clínico de risco pelo psicólogo(a).
                </li>
                <li>
                  Os módulos de apoio ao <strong>Receita Saúde</strong>,{" "}
                  <strong>Livro-Caixa</strong> e{" "}
                  <strong>Resumo Anual IRPF</strong> organizam recebimentos e
                  despesas para facilitar a rotina contábil, mas{" "}
                  <strong>não substituem a emissão oficial</strong> no aplicativo
                  da Receita Federal, a validação de dedutibilidade fiscal nem a
                  orientação de contador habilitado.
                </li>
                <li>
                  A guarda segura de credenciais de acesso e do dispositivo
                  utilizado no consultório (incluindo quando instalado como PWA
                  no celular) é de responsabilidade do usuário.
                </li>
              </ul>
            </section>

            <section id="planos" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                3. Planos, Gratuidade e Evolução
              </h2>
              <p>
                O Mentalisty disponibiliza o <strong>Plano Gratuito</strong>{" "}
                para psicólogos autônomos iniciarem sua organização clínica e
                financeira sem exigir cartão de crédito. Eventuais planos
                profissionais ou recursos adicionais para clínicas
                multi-profissionais serão sempre comunicados com transparência e
                antecedência mínima de 30 dias, preservando o direito de
                exportação integral dos dados pelo profissional.
              </p>
            </section>

            <section id="portabilidade" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                4. Portabilidade e Backup Local Recomendado
              </h2>
              <p>
                Os dados pertencem integralmente ao consultório do profissional.
                Recomendamos utilizar periodicamente o recurso{" "}
                <strong>Backup &amp; Portabilidade (JSON)</strong> disponível em{" "}
                <em>Configurações</em> para manter uma cópia local protegida por
                senha em seu próprio computador.
              </p>
            </section>

            <section id="uso" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                5. Uso Adequado e Propriedade Intelectual
              </h2>
              <p>
                É vedado tentar contornar mecanismos de segurança, acessar dados
                de outros consultórios ou utilizar a plataforma para fins
                ilícitos. O código-fonte, identidade visual e marca Mentalisty
                são protegidos pela legislação aplicável.
              </p>
            </section>
          </CardBody>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Mentalisty · Psicologia Clínica · Termos de Uso</span>
          <Link
            href="/privacidade"
            className="font-medium text-primary hover:underline"
          >
            Ler Política de Privacidade (LGPD) →
          </Link>
        </div>
      </main>
    </div>
  );
}

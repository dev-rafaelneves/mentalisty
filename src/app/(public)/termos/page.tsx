import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, CardBody, SkipToContentLink } from "@/components/ui/primitives";
import {
  getLegalOperatorInfo,
  LEGAL_DOCUMENTS_VERSION,
} from "@/lib/legal-operator";

const SECTIONS = [
  { id: "objeto", label: "1. Objeto & Elegibilidade" },
  { id: "responsabilidade", label: "2. Ética, Telepsicologia & Fiscal 2026–2027" },
  { id: "planos", label: "3. Planos & Evolução" },
  { id: "portabilidade", label: "4. Portabilidade, Backup & Encerramento" },
  { id: "uso", label: "5. Uso Adequado & Contato" },
];

export default function TermsOfUsePage() {
  const op = getLegalOperatorInfo();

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
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
            Termos de Uso
          </h1>
          <p className="text-sm text-muted-foreground">
            Mentalisty · Psicologia Clínica · Versão{" "}
            <span className="font-mono">{LEGAL_DOCUMENTS_VERSION.terms}</span> ·{" "}
            {LEGAL_DOCUMENTS_VERSION.effectiveDateLabel}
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
                1. Objeto, Operador e Elegibilidade Profissional
              </h2>
              <p>
                O <strong>{op.platformName}</strong> (operado por{" "}
                <strong>{op.operatorName}</strong>) é um sistema web de gestão
                clínica e financeira voltado a psicólogos(as) devidamente
                inscritos(as) e regulares junto ao Conselho Regional de
                Psicologia (CRP). Ao criar sua conta e registrar o aceite destes
                Termos, da{" "}
                <Link
                  href="/privacidade"
                  className="font-medium text-primary hover:underline"
                >
                  Política de Privacidade e do DPA
                </Link>
                , o profissional declara estar legalmente habilitado para o
                exercício da Psicologia e responsabiliza-se pela veracidade dos
                dados cadastrais e profissionais informados.
              </p>
            </section>

            <section id="responsabilidade" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                2. Responsabilidade Clínica, Ética, Telepsicologia e Fiscal (2026–2027)
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  O conteúdo inserido em anamneses, evoluções do Prontuário
                  Psicológico, adendos, Anotações Privadas, Contrato Terapêutico
                  Digital e Documentos CFP (Declaração, Atestado, Relatório,
                  Laudo e Parecer — <strong>Resolução CFP nº 06/2019</strong>)
                  é de responsabilidade exclusiva do profissional autor.
                </li>
                <li>
                  Para atendimentos online, o profissional declara observar a{" "}
                  <strong>Resolução CFP nº 09/2024</strong> (serviços
                  psicológicos mediados por TICs), utilizando salas de
                  teleconsulta exclusivamente sob{" "}
                  <code className="font-mono text-xs">https://</code> com
                  criptografia adequada e preservando o sigilo do ambiente.
                </li>
                <li>
                  No atendimento a menores de 18 anos, compete ao profissional
                  assegurar a autorização do responsável legal nos termos do{" "}
                  <strong>Art. 14 da LGPD</strong> e{" "}
                  <strong>Art. 8º do Código de Ética Profissional do Psicólogo</strong>.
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
                  Os módulos de apoio ao <strong>Receita Saúde</strong> (IN RFB
                  nº 2.240/2024), <strong>Livro-Caixa</strong>,{" "}
                  <strong>Resumo Anual IRPF</strong>, suporte a{" "}
                  <strong>CNPJ Alfanumérico</strong> (IN RFB nº 2.229/2024) e
                  enquadramento de <strong>CNPJ Técnico / PFAE</strong> (LC nº
                  214/2025 — Reforma Tributária IBS/CBS) organizam recebimentos
                  e despesas para facilitar a rotina contábil, mas{" "}
                  <strong>não substituem a emissão oficial</strong> nos sistemas
                  da Receita Federal, a validação de dedutibilidade fiscal nem a
                  orientação de contador habilitado.
                </li>
                <li>
                  A guarda segura das credenciais, a verificação do e-mail
                  profissional e o bloqueio do dispositivo utilizado (desktop ou
                  PWA no celular) são de responsabilidade do usuário.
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
                4. Portabilidade, Backup Criptografado e Encerramento de Conta
              </h2>
              <p>
                Os dados pertencem integralmente ao consultório do profissional.
                Recomendamos utilizar periodicamente o recurso{" "}
                <strong>Backup &amp; Portabilidade Criptografado (AES-256-GCM)</strong>{" "}
                em <em>Configurações</em> para manter uma cópia local protegida
                por senha sob sua guarda. Em caso de encerramento de conta, a
                guarda legal mínima de 5 anos dos prontuários (Res. CFP nº
                01/2009) permanece sob responsabilidade do profissional após a
                exportação integral dos arquivos.
              </p>
            </section>

            <section id="uso" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                5. Uso Adequado, Propriedade Intelectual e Contato Legal
              </h2>
              <p>
                É vedado tentar contornar mecanismos de segurança, acessar dados
                de outros consultórios ou utilizar a plataforma para fins
                ilícitos. O código-fonte, identidade visual e marca Mentalisty
                são protegidos pela legislação aplicável. Em conformidade com o{" "}
                <strong>Marco Civil da Internet (Lei nº 12.965/2014)</strong> e
                o <strong>Decreto nº 7.962/2013</strong>, dúvidas, solicitações
                de suporte ou questões legais podem ser enviadas para{" "}
                <a
                  href={`mailto:${op.supportEmail}`}
                  className="font-mono text-primary hover:underline"
                >
                  {op.supportEmail}
                </a>{" "}
                ou ao canal de privacidade (DPO) em{" "}
                <a
                  href={`mailto:${op.dpoEmail}`}
                  className="font-mono text-primary hover:underline"
                >
                  {op.dpoEmail}
                </a>
                .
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
            Ler Política de Privacidade &amp; DPA (LGPD) →
          </Link>
        </div>
      </main>
    </div>
  );
}

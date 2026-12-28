import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge, Card, CardBody, SkipToContentLink } from "@/components/ui/primitives";

const SECTIONS = [
  { id: "papeis", label: "1. Controlador e Operador" },
  { id: "dados", label: "2. Dados e Finalidades" },
  { id: "cfp", label: "3. Separação CFP & 5 Anos" },
  { id: "links-publicos", label: "4. Links Públicos LGPD" },
  { id: "seguranca", label: "5. Segurança, PWA & Auditoria" },
  { id: "direitos", label: "6. Direitos & Portabilidade" },
];

export default function PrivacyPolicyPage() {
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
          <Badge tone="sage">
            <ShieldCheck className="h-3.5 w-3.5" />
            LGPD (Lei nº 13.709/2018) &amp; CFP Res. nº 01/2009
          </Badge>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
            Política de Privacidade
          </h1>
          <p className="text-sm text-muted-foreground">
            Mentalisty · Psicologia Clínica · Atualizada em Dezembro de 2026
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
            <section id="papeis" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                1. Papéis no Tratamento de Dados (Controlador e Operador)
              </h2>
              <p>
                No contexto da Lei Geral de Proteção de Dados Pessoais (Lei nº
                13.709/2018 — LGPD), o <strong>psicólogo(a) ou consultório</strong>{" "}
                que utiliza o Mentalisty atua como <strong>Controlador</strong>{" "}
                dos dados pessoais e dados pessoais sensíveis de seus pacientes,
                sendo responsável pelas decisões clínicas, éticas e fiscais.
              </p>
              <p>
                A plataforma <strong>Mentalisty</strong> atua como{" "}
                <strong>Operadora</strong> de tecnologia, fornecendo a
                infraestrutura de gestão de agenda, cadastro, prontuário
                psicológico, anotações privadas e controle financeiro estritamente
                segundo as instruções do profissional autenticado.
              </p>
            </section>

            <section id="dados" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                2. Dados Coletados e Finalidades
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Dados do Psicólogo(a):</strong> nome, e-mail, número
                  de CRP, telefone/WhatsApp, CPF/CNPJ opcional, Chave Pix e
                  preferências operacionais — para autenticação, identificação em
                  documentos oficiais (CFP) e organização do consultório.
                </li>
                <li>
                  <strong>Dados Cadastrais e Fiscais do Paciente:</strong> nome
                  completo, nome social, data de nascimento, CPF, contato de
                  emergência e dados do responsável financeiro (CPF pagador vs.
                  beneficiário) — para prestação do serviço e cumprimento da
                  rotina fiscal (Receita Saúde).
                </li>
                <li>
                  <strong>Dados Sensíveis de Saúde:</strong> anamnese inicial,
                  evoluções do Prontuário Psicológico, Anotações Privadas
                  (Registro Documental), respostas de escalas de acompanhamento
                  clínico (<code className="font-mono text-xs">PHQ-9</code>,{" "}
                  <code className="font-mono text-xs">GAD-7</code> e{" "}
                  <code className="font-mono text-xs">DASS-21</code>), Contrato
                  Terapêutico Digital e Documentos CFP (Art. 9º a 14) — tratados
                  com base na tutela da saúde por profissional habilitado (Art.
                  11, II, &ldquo;f&rdquo; da LGPD) e no consentimento registrado
                  do paciente.
                </li>
              </ul>
            </section>

            <section id="cfp" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                3. Separação CFP, Sigilo e Guarda Mínima de 5 Anos
              </h2>
              <p>
                Em conformidade com a <strong>Resolução CFP nº 01/2009</strong>{" "}
                e a <strong>Resolução CFP nº 06/2019</strong>:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Prontuário Psicológico</strong> (
                  <code className="font-mono text-xs">clinical_evolutions</code>) e{" "}
                  <strong>Anotações Privadas</strong> (
                  <code className="font-mono text-xs">private_notes</code>) são
                  armazenados em coleções fisicamente separadas. Anotações
                  Privadas são restritas ao identificador único (UID) do psicólogo
                  autor nas regras de segurança do banco e nunca entram na
                  exportação do prontuário.
                </li>
                <li>
                  Evoluções finalizadas, Contratos Terapêuticos assinados e
                  Documentos CFP (Atestado, Relatório, Laudo e Parecer)
                  tornam-se <strong>imutáveis</strong> no servidor (com carimbo
                  de data/hora, CRP e hash criptográfico SHA-256), admitindo
                  apenas adendos cronológicos no prontuário.
                </li>
                <li>
                  A exportação de agenda (<code className="font-mono text-xs">.ics</code>)
                  utiliza por padrão o <strong>modo sigiloso CFP</strong> com
                  iniciais do paciente (ex.: <em>M.S.</em>), evitando exposição
                  de nomes completos em calendários externos.
                </li>
                <li>
                  Documentos clínicos e fichas de pacientes não sofrem exclusão
                  física acidental, respeitando o prazo legal mínimo de guarda de{" "}
                  <strong>5 anos</strong>.
                </li>
              </ul>
            </section>

            <section id="links-publicos" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                4. Links Públicos de Uso Único (Anamnese, Contrato Digital e Escalas)
              </h2>
              <p>
                Quando o psicólogo envia um link público de{" "}
                <strong>Cadastro &amp; Anamnese Inicial</strong> (
                <code className="font-mono text-xs">/anamnese</code>),{" "}
                <strong>Contrato Terapêutico Digital</strong> (
                <code className="font-mono text-xs">/contrato</code>) ou{" "}
                <strong>Escalas Clínicas</strong> (
                <code className="font-mono text-xs">/escala</code>), o endereço
                utiliza um token aleatório de alta entropia (32 bytes), uso
                único, validade limitada, bloqueio de indexação por buscadores (
                <code className="font-mono text-xs">noindex, nofollow</code> e{" "}
                <code className="font-mono text-xs">robots.txt</code>) e
                cabeçalho{" "}
                <code className="font-mono text-xs">Cache-Control: no-store</code>.
                O paciente não precisa criar conta e, após o envio ou aceite
                com registro de data/hora e integridade SHA-256, o link é
                invalidado automaticamente.
              </p>
            </section>

            <section id="seguranca" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                5. Infraestrutura, PWA Seguro (LGPD-Strict) e Trilha de Auditoria
              </h2>
              <p>
                Os dados são transmitidos exclusivamente via HTTPS/TLS e
                armazenados no <strong>Google Cloud Firestore</strong> com
                criptografia em repouso gerenciada pelo Google Cloud e isolamento
                multi-tenant imposto por <strong>Firestore Security Rules</strong>.
                Ações sensíveis geram registros imutáveis em{" "}
                <code className="font-mono text-xs">audit_logs</code>,
                sanitizados para jamais armazenar textos clínicos, respostas de
                anamnese/escalas, senhas ou CPFs.
              </p>
              <p>
                No modo aplicativo instalável (<strong>PWA</strong>), o{" "}
                <strong>Service Worker</strong> opera em política{" "}
                <strong>LGPD-strict</strong>: armazena localmente apenas ícones,
                manifesto e recursos estáticos da interface, jamais fazendo cache
                de chamadas ao banco de dados, prontuários, contratos ou links de
                pacientes.
              </p>
            </section>

            <section id="direitos" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                6. Direitos do Titular e Portabilidade
              </h2>
              <p>
                Pacientes podem exercer seus direitos previstos no Art. 18 da
                LGPD (confirmação de tratamento, acesso, correção de dados
                incompletos e informações sobre guarda legal) diretamente junto
                ao psicólogo(a) Controlador. O psicólogo conta com ferramenta
                nativa de <strong>Backup e Portabilidade em JSON</strong> nas
                Configurações do consultório para exportar seus dados a qualquer
                momento.
              </p>
            </section>
          </CardBody>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Mentalisty · Psicologia Clínica · Conformidade LGPD &amp; CFP</span>
          <Link href="/termos" className="font-medium text-primary hover:underline">
            Ler Termos de Uso →
          </Link>
        </div>
      </main>
    </div>
  );
}

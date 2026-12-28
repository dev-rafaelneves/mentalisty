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
  { id: "operador-dpo", label: "1. Operador, Controlador & DPO" },
  { id: "dados", label: "2. Dados, Bases Legais & Menores" },
  { id: "cfp", label: "3. Sigilo CFP, Telepsicologia & 5 Anos" },
  { id: "links-publicos", label: "4. Links Públicos LGPD" },
  { id: "seguranca-incidentes", label: "5. Segurança, PWA & Incidentes ANPD" },
  { id: "cookies-storage", label: "6. Cookies & Armazenamento Local" },
  { id: "dpa", label: "7. Acordo de Processamento (DPA)" },
  { id: "direitos-encerramento", label: "8. Direitos, Portabilidade & Encerramento" },
];

export default function PrivacyPolicyPage() {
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
            Política de Privacidade &amp; DPA (LGPD)
          </h1>
          <p className="text-sm text-muted-foreground">
            Mentalisty · Psicologia Clínica · Versão{" "}
            <span className="font-mono">{LEGAL_DOCUMENTS_VERSION.privacy}</span>{" "}
            (DPA v<span className="font-mono">{LEGAL_DOCUMENTS_VERSION.dpa}</span>) ·{" "}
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
            <section id="operador-dpo" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                1. Identificação do Operador, Controlador e Encarregado (DPO)
              </h2>
              <p>
                No contexto da Lei Geral de Proteção de Dados Pessoais (
                <strong>Lei nº 13.709/2018 — LGPD</strong>), o{" "}
                <strong>psicólogo(a) ou consultório</strong> autenticado no{" "}
                <strong>{op.platformName}</strong> atua como{" "}
                <strong>Controlador</strong> dos dados pessoais e sensíveis de
                seus pacientes, sendo responsável pelas decisões clínicas,
                éticas e fiscais.
              </p>
              <p>
                A plataforma <strong>{op.platformName}</strong> atua como{" "}
                <strong>Operadora</strong> de tecnologia (Art. 39 da LGPD),
                processando os dados estritamente segundo as instruções do
                profissional habilitado. Em conformidade com o{" "}
                <strong>Art. 41 da LGPD</strong>, a{" "}
                <strong>Resolução CD/ANPD nº 18/2024</strong> e o{" "}
                <strong>Decreto nº 7.962/2013</strong>:
              </p>
              <div className="rounded-2xl border border-border bg-surface-muted/45 p-4 text-xs space-y-1">
                <p>
                  <strong>Operador da Plataforma:</strong> {op.operatorName}
                </p>
                <p>
                  <strong>Identificação Fiscal:</strong>{" "}
                  {op.operatorDocumentLabel} ({op.cityState})
                </p>
                <p>
                  <strong>Encarregado pelo Tratamento de Dados (DPO):</strong>{" "}
                  {op.dpoName}
                </p>
                <p>
                  <strong>Canal oficial de Privacidade / DPO:</strong>{" "}
                  <a
                    href={`mailto:${op.dpoEmail}`}
                    className="font-mono text-primary hover:underline"
                  >
                    {op.dpoEmail}
                  </a>{" "}
                  (prazo de resposta em até {op.dataSubjectResponseDays} dias)
                </p>
                <p>
                  <strong>Suporte técnico e atendimento:</strong>{" "}
                  <a
                    href={`mailto:${op.supportEmail}`}
                    className="font-mono text-primary hover:underline"
                  >
                    {op.supportEmail}
                  </a>
                </p>
              </div>
            </section>

            <section id="dados" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                2. Dados Coletados, Bases Legais e Proteção de Menores (Art. 14)
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Dados do Psicólogo(a):</strong> nome, e-mail
                  verificado, número de CRP, telefone/WhatsApp, enquadramento
                  fiscal (PF, PF com CNPJ Técnico/PFAE — LC nº 214/2025, ou PJ
                  com CNPJ numérico/alfanumérico — IN RFB nº 2.229/2024), Chave
                  Pix e registro de aceite dos Termos e DPA — tratados para
                  execução de contrato (Art. 7º, V) e cumprimento de obrigação
                  legal (Art. 7º, II).
                </li>
                <li>
                  <strong>Dados Cadastrais e Fiscais do Paciente:</strong> nome
                  completo, nome social, data de nascimento, CPF, contato de
                  emergência e responsável financeiro (CPF pagador vs.
                  beneficiário) — para prestação do serviço e obrigações fiscais
                  (Receita Saúde — IN RFB nº 2.240/2024 e Livro-Caixa).
                </li>
                <li>
                  <strong>Dados Sensíveis de Saúde:</strong> anamnese inicial,
                  evoluções do Prontuário Psicológico, Anotações Privadas
                  (Registro Documental), respostas de escalas clínicas (
                  <code className="font-mono text-xs">PHQ-9</code>,{" "}
                  <code className="font-mono text-xs">GAD-7</code> e{" "}
                  <code className="font-mono text-xs">DASS-21</code>), Contrato
                  Terapêutico Digital e Documentos CFP (Art. 9º a 14) — tratados
                  com base na tutela da saúde por profissional habilitado (Art.
                  11, II, &ldquo;f&rdquo; da LGPD) e consentimento registrado.
                </li>
                <li>
                  <strong>Crianças e Adolescentes (Menores de 18 anos — Art. 14 LGPD &amp; Art. 8º Código de Ética CFP):</strong>{" "}
                  ao identificar data de nascimento de menor de 18 anos no
                  formulário público, o sistema exige obrigatoriamente a
                  identificação do <strong>Responsável Legal</strong> (nome
                  completo, vínculo e consentimento expresso específico).
                </li>
              </ul>
            </section>

            <section id="cfp" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                3. Separação CFP, Telepsicologia (Res. 09/2024) e Guarda de 5 Anos
              </h2>
              <p>
                Em conformidade com as <strong>Resoluções CFP nº 01/2009</strong>,{" "}
                <strong>nº 06/2019</strong> e{" "}
                <strong>nº 09/2024 (Telepsicologia / TICs)</strong>:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Prontuário Psicológico</strong> (
                  <code className="font-mono text-xs">clinical_evolutions</code>) e{" "}
                  <strong>Anotações Privadas</strong> (
                  <code className="font-mono text-xs">private_notes</code>) são
                  mantidos em coleções fisicamente separadas. Anotações Privadas
                  são restritas ao UID do psicólogo autor nas regras do banco e
                  jamais entram na exportação do prontuário.
                </li>
                <li>
                  Evoluções finalizadas, Contratos Terapêuticos assinados,
                  Escalas concluídas e Documentos CFP (Atestado, Relatório,
                  Laudo e Parecer) tornam-se <strong>imutáveis</strong> no
                  servidor (com carimbo de data/hora, CRP e hash criptográfico
                  SHA-256), admitindo apenas adendos cronológicos no prontuário.
                </li>
                <li>
                  Atendimentos mediados por TICs (<strong>CFP Res. nº 09/2024</strong>)
                  exigem exclusivamente links criptografados via{" "}
                  <code className="font-mono text-xs">https://</code>; a
                  exportação de agenda (<code className="font-mono text-xs">.ics</code>)
                  usa por padrão o modo sigiloso com iniciais (ex.: <em>M.S.</em>).
                </li>
                <li>
                  Documentos clínicos e fichas de pacientes têm exclusão física
                  bloqueada nas regras do servidor para cumprir o prazo mínimo
                  legal de guarda de <strong>5 anos</strong>.
                </li>
              </ul>
            </section>

            <section id="links-publicos" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                4. Links Públicos de Uso Único (Minimização &amp; LGPD Art. 6º III)
              </h2>
              <p>
                Links públicos de <strong>Anamnese</strong> (
                <code className="font-mono text-xs">/anamnese</code>),{" "}
                <strong>Contrato Digital</strong> (
                <code className="font-mono text-xs">/contrato</code>) e{" "}
                <strong>Escalas Clínicas</strong> (
                <code className="font-mono text-xs">/escala</code>) exigem conta
                com e-mail profissional verificado, utilizam token aleatório de
                alta entropia (32 bytes), validade limitada, minimização de
                dados no link (exibindo apenas primeiro nome para saudação, sem
                expor telefone/e-mail/CPF prévios), whitelist estrita de campos
                nas Firestore Rules, bloqueio de indexação (
                <code className="font-mono text-xs">noindex, nofollow</code> e{" "}
                <code className="font-mono text-xs">robots.txt</code>) e
                cabeçalhos{" "}
                <code className="font-mono text-xs">Cache-Control: private, no-store</code>{" "}
                e <code className="font-mono text-xs">Referrer-Policy: no-referrer</code>.
              </p>
            </section>

            <section id="seguranca-incidentes" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                5. Segurança Técnica, PWA LGPD-Strict e Resposta a Incidentes (ANPD)
              </h2>
              <p>
                Os dados trafegam exclusivamente via HTTPS/TLS (com{" "}
                <strong>HSTS</strong> e <strong>Content-Security-Policy</strong>)
                e são armazenados no <strong>Google Cloud Firestore</strong> com
                criptografia em repouso gerenciada pelo Google Cloud, isolamento
                multi-tenant por <strong>Firestore Security Rules</strong>,
                encerramento automático de sessão após{" "}
                <strong>30 minutos de inatividade</strong> e trilha de auditoria
                append-only (<code className="font-mono text-xs">audit_logs</code>)
                sanitizada para nunca registrar textos clínicos, senhas ou CPFs.
              </p>
              <p>
                No modo aplicativo (<strong>PWA</strong>), o{" "}
                <strong>Service Worker</strong> opera em política{" "}
                <strong>LGPD-strict</strong>: faz cache apenas de ícones,
                manifesto e arquivos estáticos de interface — jamais faz cache
                de chamadas ao banco, prontuários, contratos ou links de
                pacientes.
              </p>
              <p>
                <strong>Comunicação de Incidentes de Segurança (Art. 48 LGPD &amp; Res. CD/ANPD nº 15/2024):</strong>{" "}
                em caso de incidente de segurança que possa acarretar risco ou
                dano relevante aos titulares, a Operadora compromete-se a
                notificar o psicólogo(a) Controlador em prazo hábil para
                comunicação à <strong>ANPD</strong> e aos titulares em até{" "}
                <strong>
                  {op.anpdIncidentNotificationBusinessDays} dias úteis
                </strong>{" "}
                da ciência do evento, fornecendo os registros técnicos e medidas
                de contenção adotadas.
              </p>
            </section>

            <section id="cookies-storage" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                6. Transparência sobre Cookies e Armazenamento Local (Marco Civil)
              </h2>
              <p>
                O Mentalisty <strong>não utiliza cookies de publicidade</strong>,
                pixels de rastreamento, fingerprinting nem ferramentas de
                análise comportamental de terceiros. Utilizamos exclusivamente
                armazenamento técnico estritamente necessário no navegador (
                <code className="font-mono text-xs">IndexedDB</code> do Firebase
                Auth para manter a sessão autenticada e{" "}
                <code className="font-mono text-xs">localStorage</code> para a
                preferência visual de tema claro/escuro e aviso de instalação do
                PWA).
              </p>
            </section>

            <section id="dpa" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                7. Acordo de Processamento de Dados — DPA (Operador × Controlador)
              </h2>
              <p>
                Ao aceitar esta Política no cadastro, o psicólogo(a)
                (Controlador) e a plataforma Mentalisty (Operadora) celebram
                este <strong>Acordo de Processamento de Dados (DPA v{LEGAL_DOCUMENTS_VERSION.dpa})</strong>{" "}
                nos termos do Art. 39 e Art. 46 da LGPD: (i) a Operadora trata
                dados apenas para prover as funcionalidades contratadas, vedado
                uso próprio, comercialização ou treinamento de modelos de IA com
                dados clínicos; (ii) a infraestrutura de suboperadores limita-se
                ao <strong>Google Cloud / Firebase</strong> (com padrões
                internacionais ISO 27001 e SOC 2); (iii) a Operadora disponibiliza
                meios técnicos de exportação e auditoria para o Controlador
                atender requisições de titulares.
              </p>
            </section>

            <section id="direitos-encerramento" className="space-y-2.5 scroll-mt-24">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                8. Direitos do Titular, Backup Criptografado e Encerramento de Conta
              </h2>
              <p>
                Pacientes podem exercer seus direitos previstos no{" "}
                <strong>Art. 18 da LGPD</strong> (confirmação, acesso,
                correção e informações sobre guarda legal) diretamente junto ao
                psicólogo(a) Controlador, ou acionar nosso DPO em{" "}
                <a
                  href={`mailto:${op.dpoEmail}`}
                  className="font-mono text-primary hover:underline"
                >
                  {op.dpoEmail}
                </a>
                . O psicólogo dispõe de ferramenta nativa de{" "}
                <strong>
                  Backup &amp; Portabilidade criptografado em AES-256-GCM
                </strong>{" "}
                (ou JSON com SHA-256) em <em>Configurações</em>.
              </p>
              <p>
                <strong>Encerramento de conta × Guarda Legal (Art. 16 LGPD × CFP Res. 01/2009):</strong>{" "}
                caso deseje encerrar sua conta, o psicólogo deve primeiro baixar
                seu backup criptografado completo para manter a guarda mínima
                legal de <strong>5 anos</strong> dos prontuários sob sua
                responsabilidade ética, e solicitar o encerramento definitivo do
                acesso pelo canal{" "}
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
          <span>Mentalisty · Psicologia Clínica · Conformidade LGPD &amp; CFP</span>
          <Link href="/termos" className="font-medium text-primary hover:underline">
            Ler Termos de Uso →
          </Link>
        </div>
      </main>
    </div>
  );
}

import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Badge, Card, CardBody } from "@/components/ui/primitives";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-background">
      <header className="border-b border-border/80 bg-surface/90 backdrop-blur-sm sticky top-0 z-20">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao início
          </Link>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 space-y-6">
        <div className="space-y-2">
          <Badge tone="sage">
            <ShieldCheck className="h-3.5 w-3.5" />
            LGPD (Lei nº 13.709/2018) &amp; CFP Res. nº 01/2009
          </Badge>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-foreground">
            Política de Privacidade
          </h1>
          <p className="text-sm text-muted-foreground">
            Versão 1.0 · Última atualização: Dezembro de 2026
          </p>
        </div>

        <Card>
          <CardBody className="pt-6 space-y-6 text-sm text-foreground/90 leading-relaxed">
            <section className="space-y-2">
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

            <section className="space-y-2">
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
                  evoluções do Prontuário Psicológico e Anotações Privadas
                  (Registro Documental) — tratados com base na tutela da saúde
                  por profissional habilitado (Art. 11, II, &ldquo;f&rdquo; da
                  LGPD) e no consentimento registrado do paciente.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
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
                  <code>clinical_evolutions</code>) e{" "}
                  <strong>Anotações Privadas</strong> (<code>private_notes</code>
                  ) são armazenados em coleções fisicamente separadas. Anotações
                  Privadas são restritas ao identificador único (UID) do psicólogo
                  autor nas regras de segurança do banco e nunca entram na
                  exportação do prontuário.
                </li>
                <li>
                  Evoluções finalizadas tornam-se <strong>imutáveis</strong> no
                  servidor (com carimbo de data/hora, CRP e hash criptográfico
                  SHA-256), admitindo apenas adendos cronológicos.
                </li>
                <li>
                  Documentos clínicos e fichas de pacientes não sofrem exclusão
                  física acidental, respeitando o prazo legal mínimo de guarda de{" "}
                  <strong>5 anos</strong>.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                4. Link Público de Anamnese (Sem Conta de Paciente)
              </h2>
              <p>
                Quando o psicólogo gera um link público de pré-cadastro e
                anamnese, o endereço utiliza um token aleatório de alta entropia
                (32 bytes), uso único, validade de 7 dias e cabeçalho{" "}
                <code>Cache-Control: no-store</code>. Após o envio com aceite
                obrigatório do termo LGPD e importação na ficha privada do
                consultório, o documento temporário é automaticamente removido.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                5. Infraestrutura, Segurança e Trilha de Auditoria
              </h2>
              <p>
                Os dados são transmitidos exclusivamente via HTTPS/TLS e
                armazenados no <strong>Google Cloud Firestore</strong> com
                criptografia em repouso gerenciada pelo Google Cloud e isolamento
                multi-tenant imposto por <strong>Firestore Security Rules</strong>.
                Ações sensíveis geram registros imutáveis em{" "}
                <code>audit_logs</code>, sanitizados para jamais armazenar textos
                clínicos, respostas de anamnese, senhas ou CPFs.
              </p>
            </section>

            <section className="space-y-2">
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
          <span>Mentalisty · Conformidade LGPD &amp; CFP</span>
          <Link href="/termos" className="font-medium text-primary hover:underline">
            Ler Termos de Uso →
          </Link>
        </div>
      </main>
    </div>
  );
}

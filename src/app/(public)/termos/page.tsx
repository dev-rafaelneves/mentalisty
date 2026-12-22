import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Badge, Card, CardBody } from "@/components/ui/primitives";

export default function TermsOfUsePage() {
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
            <FileText className="h-3.5 w-3.5" />
            Beta Fechado · Condições de Uso
          </Badge>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-foreground">
            Termos de Uso
          </h1>
          <p className="text-sm text-muted-foreground">
            Versão 1.0 · Última atualização: Dezembro de 2026
          </p>
        </div>

        <Card>
          <CardBody className="pt-6 space-y-6 text-sm text-foreground/90 leading-relaxed">
            <section className="space-y-2">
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

            <section className="space-y-2">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                2. Responsabilidade Clínica, Ética e Fiscal
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  O conteúdo inserido em anamneses, evoluções do Prontuário
                  Psicológico, adendos, Anotações Privadas e documentos emitidos
                  é de responsabilidade exclusiva do profissional autor.
                </li>
                <li>
                  O módulo de apoio ao <strong>Receita Saúde</strong> organiza os
                  dados recebidos e gera arquivos CSV para facilitar a rotina do
                  profissional, mas{" "}
                  <strong>não substitui a emissão oficial</strong> no aplicativo
                  da Receita Federal nem orientação contábil especializada.
                </li>
                <li>
                  A guarda segura de credenciais de acesso e do dispositivo
                  utilizado no consultório é de responsabilidade do usuário.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                3. Programa Beta Fechado
              </h2>
              <p>
                Durante o período de <strong>Beta Fechado</strong>, o acesso é
                gratuito e destinado à validação operacional com psicólogos
                parceiros. Eventuais mudanças de planos comerciais futuros serão
                comunicadas com antecedência mínima de 30 dias, sempre garantindo
                o direito de exportação integral dos dados pelo profissional.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                4. Portabilidade e Backup Local Recomendado
              </h2>
              <p>
                Os dados pertencem integralmente ao consultório do profissional.
                Recomendamos utilizar periodicamente o recurso{" "}
                <strong>Backup &amp; Portabilidade (JSON)</strong> disponível em{" "}
                <em>Configurações</em> para manter uma cópia local criptografada
                ou protegida por senha em seu próprio computador.
              </p>
            </section>

            <section className="space-y-2">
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
          <span>Mentalisty · Termos de Uso v1.0</span>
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

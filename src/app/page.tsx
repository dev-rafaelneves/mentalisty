import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarCheck2, FileLock2, ShieldCheck, Wallet } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Badge, Button, Card, CardBody } from "@/components/ui/primitives";
import { getOptionalSessionContext } from "@/lib/session";

export default async function HomePage() {
  const session = await getOptionalSessionContext();
  if (session) {
    redirect("/painel");
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="border-b border-border/80 bg-surface/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <div className="flex items-center gap-2.5">
            <Link href="/entrar">
              <Button variant="ghost" size="sm">
                Entrar
              </Button>
            </Link>
            <Link href="/cadastro">
              <Button size="sm">Começar no Beta</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-3xl">
            <Badge tone="sage" className="mb-5">
              Beta Fechado · Pensado para Psicólogos Autônomos
            </Badge>
            <h1 className="font-serif text-4xl font-semibold tracking-tight text-foreground sm:text-5xl leading-[1.12]">
              Seu consultório organizado, leve e protegido pelo sigilo que a Psicologia exige.
            </h1>
            <p className="mt-5 text-lg text-muted-foreground leading-relaxed max-w-2xl">
              O Mentalisty reúne agenda clínica, cadastro de pacientes, prontuário aderente à
              Resolução CFP nº 01/2009 e controle financeiro com apoio ao Receita Saúde — sem
              complexidade desnecessária.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/cadastro">
                <Button size="lg">
                  Criar minha conta gratuita
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/entrar">
                <Button variant="outline" size="lg">
                  Já tenho conta
                </Button>
              </Link>
            </div>
          </div>

          <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardBody className="pt-6">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <FileLock2 className="h-5 w-5" />
                </div>
                <h2 className="font-semibold text-foreground">CFP &amp; Sigilo</h2>
                <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                  Separação clara entre Prontuário Psicológico e Anotações Privadas, com evoluções
                  traváveis e criptografia AES-256-GCM.
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="pt-6">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <CalendarCheck2 className="h-5 w-5" />
                </div>
                <h2 className="font-semibold text-foreground">Agenda Recorrente</h2>
                <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                  Sessões semanais e quinzenais, diferenciação de falta cobrada vs. não cobrada e
                  lembretes rápidos via WhatsApp.
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="pt-6">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <Wallet className="h-5 w-5" />
                </div>
                <h2 className="font-semibold text-foreground">Financeiro &amp; Pix</h2>
                <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                  Cobrança por sessão ou pacote mensal, envio de Pix em 1 clique e dados prontos
                  para o Receita Saúde.
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="pt-6">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="font-semibold text-foreground">LGPD &amp; 2FA</h2>
                <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                  Isolamento rigoroso por consultório, autenticação em duas etapas opcional e
                  trilha completa de auditoria.
                </p>
              </CardBody>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/80 py-6 text-center text-xs text-muted-foreground">
        Mentalisty · Fundação Clínica Segura (Fase 0) · Dados protegidos sob LGPD e Res. CFP 01/2009
      </footer>
    </div>
  );
}

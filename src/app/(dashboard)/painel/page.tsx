import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  FileLock2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from "@/components/ui/primitives";
import { listRecentAuditLogs } from "@/lib/audit";
import { requireSessionContext } from "@/lib/session";
import { formatCentsToBrl } from "@/lib/validators";
import { getWorkspaceProfileData } from "@/modules/organizations/service";
import { getPatientMetrics } from "@/modules/patients/service";

export default async function DashboardHomePage() {
  const ctx = await requireSessionContext({ redirectOnUnauth: true });
  const [workspace, recentLogs, patientMetrics] = await Promise.all([
    getWorkspaceProfileData({
      userId: ctx.userId,
      organizationId: ctx.organizationId,
    }),
    listRecentAuditLogs(ctx.organizationId, 5),
    getPatientMetrics(ctx.organizationId),
  ]);

  const firstName = workspace.user.name.split(" ")[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {workspace.organization.name}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-foreground">
            Olá, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            CRP {workspace.profile?.crpNumber ?? "não informado"} · Plano{" "}
            {workspace.subscription.planName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/pacientes/novo">
            <Button size="sm">
              <Plus className="h-4 w-4" />
              Novo paciente
            </Button>
          </Link>
          <Link href="/configuracoes">
            <Button variant="outline" size="sm">
              Configurações
            </Button>
          </Link>
        </div>
      </div>

      {/* Operational & Security Status Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Pacientes Ativos
              </span>
              <Badge tone="sage">{patientMetrics.withAnamnesis} anamneses</Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {patientMetrics.active}
            </p>
            <Link
              href="/pacientes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Ver lista de pacientes
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Sigilo &amp; LGPD
              </span>
              <Badge tone="success">AES-256-GCM</Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {patientMetrics.withLgpdConsent}/{patientMetrics.total}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Termos LGPD aceitos · {recentLogs.length} eventos recentes na auditoria.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Padrão de Sessão
              </span>
              <Badge tone="sage">{workspace.settings.defaultSessionDurationMin} min</Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {formatCentsToBrl(workspace.settings.defaultSessionPriceCents)}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed truncate">
              {workspace.settings.pixKey
                ? `Pix: ${workspace.settings.pixKey}`
                : "Adicione sua chave Pix nas configurações."}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Proteção da Conta
              </span>
              {workspace.user.twoFactorEnabled ? (
                <Badge tone="success">
                  <ShieldCheck className="h-3 w-3" />
                  2FA Ativo
                </Badge>
              ) : (
                <Badge tone="warning">
                  <ShieldAlert className="h-3 w-3" />
                  2FA Inativo
                </Badge>
              )}
            </div>
            <p className="font-serif text-lg font-semibold text-foreground">
              {workspace.user.twoFactorEnabled
                ? "Acesso reforçado"
                : "Ative o 2FA (TOTP)"}
            </p>
            <Link
              href="/configuracoes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Gerenciar segurança
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardBody>
        </Card>
      </div>

      {/* MVP Modules Readiness */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Estrutura do Consultório
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Fases 0 e 1 concluídas e validadas. Próximas etapas do MVP:
              </p>
            </div>
            <Badge tone="success">Fase 1 · Concluída</Badge>
          </div>
        </CardHeader>
        <CardBody className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4">
            <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Fase 0 · Fundação, Auth 2FA, Criptografia &amp; Onboarding
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Consultório isolado, CRP, Pix, templates WhatsApp e trilha de auditoria ativos.
              </p>
            </div>
          </div>

          <Link
            href="/pacientes"
            className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 hover:bg-emerald-50/70 transition-colors"
          >
            <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Fase 1 · Pacientes &amp; Anamnese Pública (LGPD)
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                CRUD completo, pagador vs. beneficiário, arquivamento CFP e link seguro de anamnese.
              </p>
            </div>
          </Link>

          <Link
            href="/agenda"
            className="flex items-start gap-3 rounded-xl border border-border p-4 hover:bg-surface-muted/50 transition-colors"
          >
            <CalendarDays className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Fase 2 &amp; 3 · Agenda Recorrente &amp; Prontuário CFP
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Sessões semanais/quinzenais, evoluções traváveis + adendos e anotações privadas.
              </p>
            </div>
          </Link>

          <Link
            href="/financeiro"
            className="flex items-start gap-3 rounded-xl border border-border p-4 hover:bg-surface-muted/50 transition-colors"
          >
            <Wallet className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Fase 4 · Financeiro, Receita Saúde &amp; PDFs
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Cobrança por sessão/pacote, exportação Receita Saúde e declarações em PDF.
              </p>
            </div>
          </Link>
        </CardBody>
      </Card>

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <FileLock2 className="h-4 w-4 text-primary" />
        <span>
          CPFs de pacientes, responsáveis financeiros e respostas da anamnese são cifrados em
          AES-256-GCM com AAD vinculado ao seu consultório.
        </span>
      </div>
    </div>
  );
}

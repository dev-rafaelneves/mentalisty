"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ExternalLink,
  FileCheck2,
  FileJson2,
  FilePenLine,
  FileSpreadsheet,
  Loader2,
  MailWarning,
  MapPin,
  Plus,
  Users,
  Video,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DashboardAnalyticsSection } from "@/components/analytics/dashboard-analytics-section";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from "@/components/ui/primitives";
import { listRecentAuditLogs } from "@/lib/audit";
import { toSafeHttpsUrl } from "@/lib/security";
import {
  formatCentsToBrl,
  resolvePsychologistDisplayName,
} from "@/lib/validators";
import {
  getClinicAnalyticsOverview,
  type ClinicAnalyticsOverview,
} from "@/modules/analytics/service";
import {
  getClinicalDashboardMetrics,
  type ClinicalDashboardMetrics,
} from "@/modules/clinical/service";
import { getMonthlyFinanceOverview } from "@/modules/finance/service";
import {
  getPatientMetrics,
  type PatientMetrics,
} from "@/modules/patients/service";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
} from "@/modules/scheduling/date-utils";
import {
  getAgendaDashboardSummary,
  type AgendaSessionItem,
} from "@/modules/scheduling/service";
import { SESSION_STATUS_META } from "@/modules/scheduling/validators";

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

function getEditorialGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

function formatTodayEditorialDate(): string {
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: DEFAULT_TIMEZONE,
  }).format(new Date());
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

const DAILY_SHORTCUTS = [
  {
    href: "/agenda",
    icon: CalendarDays,
    title: "Agendar sessão ou série",
    description:
      "Crie horários avulsos, semanais ou quinzenais com detecção automática de conflitos.",
    badge: "Agenda",
  },
  {
    href: "/pacientes/novo",
    icon: Users,
    title: "Cadastrar paciente & link LGPD",
    description:
      "Gere o link público de pré-cadastro e anamnese inicial para preenchimento no celular.",
    badge: "Pacientes",
  },
  {
    href: "/financeiro",
    icon: FileSpreadsheet,
    title: "Fechamento & Receita Saúde",
    description:
      "Dê baixa em pagamentos Pix, acompanhe pacotes e exporte o CSV para o Carnê-Leão.",
    badge: "Financeiro",
  },
  {
    href: "/configuracoes",
    icon: FileJson2,
    title: "Backup JSON & Auditoria LGPD",
    description:
      "Baixe uma cópia completa do consultório com checksum SHA-256 e revise os logs.",
    badge: "Segurança",
  },
];

export default function DashboardHomePage() {
  const { workspace } = useAuth();
  const [loadingData, setLoadingData] = useState(true);
  const [recentLogsCount, setRecentLogsCount] = useState(0);
  const [patientMetrics, setPatientMetrics] = useState<PatientMetrics>({
    total: 0,
    active: 0,
    paused: 0,
    archived: 0,
    withLgpdConsent: 0,
    withAnamnesis: 0,
  });
  const [agendaSummary, setAgendaSummary] = useState<{
    todayDateKey: string;
    todaySessions: AgendaSessionItem[];
    weekTotalCount: number;
  }>({
    todayDateKey: "",
    todaySessions: [],
    weekTotalCount: 0,
  });
  const [clinicalMetrics, setClinicalMetrics] =
    useState<ClinicalDashboardMetrics>({
      finalizedEvolutionsCount: 0,
      draftEvolutionsCount: 0,
      privateNotesCount: 0,
    });
  const [financeSummary, setFinanceSummary] = useState({
    receivedCents: 0,
    pendingCents: 0,
    overdueCents: 0,
  });
  const [inactivityDays, setInactivityDays] = useState(14);
  const [analytics, setAnalytics] = useState<ClinicAnalyticsOverview | null>(
    null,
  );
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);

  const greeting = useMemo(() => getEditorialGreeting(), []);
  const todayLabel = useMemo(() => formatTodayEditorialDate(), []);

  useEffect(() => {
    if (!workspace) return;
    let active = true;
    const todayKey = formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE);
    const currentMonthKey = todayKey.slice(0, 7);

    Promise.all([
      listRecentAuditLogs(workspace.organization.id, 10),
      getPatientMetrics(workspace.organization.id),
      getAgendaDashboardSummary(workspace.organization.id),
      getClinicalDashboardMetrics({
        userId: workspace.user.id,
        organizationId: workspace.organization.id,
      }),
      getMonthlyFinanceOverview(workspace.organization.id, currentMonthKey, {
        todayDateKey: todayKey,
      }),
    ])
      .then(([logs, metrics, agenda, clinical, finance]) => {
        if (!active) return;
        setRecentLogsCount(logs.length);
        setPatientMetrics(metrics);
        setAgendaSummary(agenda);
        setClinicalMetrics(clinical);
        setFinanceSummary({
          receivedCents: finance.summary.receivedCents,
          pendingCents: finance.summary.pendingCents,
          overdueCents: finance.summary.overdueCents,
        });
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [workspace]);

  useEffect(() => {
    if (!workspace) return;
    let active = true;
    setLoadingAnalytics(true);
    getClinicAnalyticsOverview(workspace.organization.id, {
      inactivityDaysThreshold: inactivityDays,
    })
      .then((res) => {
        if (active) setAnalytics(res);
      })
      .finally(() => {
        if (active) setLoadingAnalytics(false);
      });
    return () => {
      active = false;
    };
  }, [workspace, inactivityDays]);

  if (!workspace) return null;

  const displayName = resolvePsychologistDisplayName({
    userName: workspace.user.name,
    userEmail: workspace.user.email,
    pixRecipientName: workspace.settings.pixRecipientName,
    organizationName: workspace.organization.name,
  });
  const firstName = displayName.split(/\s+/)[0] || "Psicólogo(a)";

  return (
    <div className="space-y-6">
      {/* Editorial Greeting Banner */}
      <section className="rounded-3xl border border-border bg-surface bg-editorial-atmosphere p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold uppercase tracking-[0.14em] text-terracotta">
                {todayLabel}
              </span>
              <span className="text-border-strong">·</span>
              <span className="text-muted-foreground">
                {workspace.organization.name}
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
              {greeting},{" "}
              <span className="italic text-primary">{firstName}</span>.
            </h1>
            <p className="text-sm text-muted-foreground">
              CRP{" "}
              <span className="font-mono text-foreground/90">
                {workspace.profile?.crpNumber ?? "não informado"}
              </span>{" "}
              · Plano {workspace.subscription.planName} ·{" "}
              {patientMetrics.withLgpdConsent}/{patientMetrics.total}{" "}
              {pluralize(patientMetrics.total, "termo LGPD", "termos LGPD")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link href="/agenda">
              <Button size="md">
                <CalendarDays className="h-4 w-4" />
                Abrir agenda
              </Button>
            </Link>
            <Link href="/pacientes/novo">
              <Button variant="outline" size="md">
                <Plus className="h-4 w-4" />
                Novo paciente
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Subtle Email Verification Prompt (Only when pending) */}
      {!workspace.user.emailVerified ? (
        <AlertBanner tone="warning" title="Confirme seu e-mail profissional">
          <div className="flex flex-wrap items-center justify-between gap-3 mt-1">
            <span className="inline-flex items-center gap-1.5 text-xs">
              <MailWarning className="h-4 w-4 shrink-0" />
              Verificar seu e-mail aumenta a segurança da sua conta no Firebase
              Auth.
            </span>
            <Link
              href="/configuracoes"
              className="text-xs font-semibold underline hover:opacity-80"
            >
              Verificar em Segurança →
            </Link>
          </div>
        </AlertBanner>
      ) : null}

      {/* Editorial KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="pt-5 pb-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <CalendarDays className="h-4 w-4" />
              </span>
              <Badge tone="sage">{agendaSummary.todaySessions.length} hoje</Badge>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Agenda da Semana
              </p>
              <p className="mt-0.5 font-mono text-2xl font-semibold text-foreground tabular-nums">
                {loadingData ? "..." : agendaSummary.weekTotalCount}
                <span className="ml-1.5 font-sans text-xs font-normal text-muted-foreground">
                  {pluralize(agendaSummary.weekTotalCount, "sessão", "sessões")}
                </span>
              </p>
            </div>
            <Link
              href="/agenda"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Ver semana
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-5 pb-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <Users className="h-4 w-4" />
              </span>
              <Badge tone="neutral">
                {patientMetrics.withAnamnesis}{" "}
                {pluralize(
                  patientMetrics.withAnamnesis,
                  "anamnese",
                  "anamneses",
                )}
              </Badge>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Pacientes Ativos
              </p>
              <p className="mt-0.5 font-mono text-2xl font-semibold text-foreground tabular-nums">
                {loadingData ? "..." : patientMetrics.active}
                <span className="ml-1 font-sans text-xs font-normal text-muted-foreground">
                  de {patientMetrics.total}
                </span>
              </p>
            </div>
            <Link
              href="/pacientes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Gerenciar fichas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-5 pb-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-terracotta-soft text-terracotta-foreground">
                <FileCheck2 className="h-4 w-4" />
              </span>
              <Badge tone="success">
                {clinicalMetrics.privateNotesCount}{" "}
                {pluralize(
                  clinicalMetrics.privateNotesCount,
                  "privada",
                  "privadas",
                )}
              </Badge>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Prontuário CFP
              </p>
              <p className="mt-0.5 font-mono text-2xl font-semibold text-foreground tabular-nums">
                {loadingData ? "..." : clinicalMetrics.finalizedEvolutionsCount}
                <span className="ml-1.5 font-sans text-xs font-normal text-muted-foreground">
                  {pluralize(
                    clinicalMetrics.finalizedEvolutionsCount,
                    "finalizada",
                    "finalizadas",
                  )}
                </span>
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              {clinicalMetrics.draftEvolutionsCount}{" "}
              {pluralize(
                clinicalMetrics.draftEvolutionsCount,
                "rascunho",
                "rascunhos",
              )}{" "}
              · {recentLogsCount}{" "}
              {pluralize(recentLogsCount, "log auditado", "logs auditados")}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-5 pb-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                <Wallet className="h-4 w-4" />
              </span>
              {financeSummary.overdueCents > 0 ? (
                <Badge tone="danger">
                  Atraso {formatCentsToBrl(financeSummary.overdueCents)}
                </Badge>
              ) : (
                <Badge tone="success">Em dia</Badge>
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Recebido no Mês
              </p>
              <p className="mt-0.5 font-mono text-2xl font-semibold text-foreground tabular-nums">
                {loadingData
                  ? "..."
                  : formatCentsToBrl(financeSummary.receivedCents)}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
              <span className="whitespace-nowrap">
                A receber:{" "}
                <strong className="font-mono text-foreground">
                  {formatCentsToBrl(
                    financeSummary.pendingCents + financeSummary.overdueCents,
                  )}
                </strong>
              </span>
              <Link
                href="/financeiro"
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline shrink-0 whitespace-nowrap"
              >
                Abrir
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Today's Sessions Timeline */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                Rotina Clínica
              </p>
              <h2 className="mt-0.5 font-serif text-2xl font-semibold text-foreground">
                Atendimentos de Hoje
              </h2>
            </div>
            <Link
              href={
                agendaSummary.todayDateKey
                  ? `/agenda?view=day&date=${agendaSummary.todayDateKey}`
                  : "/agenda?view=day"
              }
            >
              <Button variant="outline" size="sm">
                Ver agenda do dia
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </CardHeader>

        <CardBody>
          {loadingData ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Carregando atendimentos de hoje...
            </div>
          ) : agendaSummary.todaySessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface-muted/35 py-10 px-4 text-center space-y-2.5">
              <p className="font-serif text-lg font-semibold text-foreground">
                Dia livre na agenda
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Nenhum atendimento agendado para hoje. Aproveite para atualizar
                evoluções ou planejar sua semana.
              </p>
              <div className="pt-1">
                <Link href="/agenda">
                  <Button variant="outline" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Agendar sessão
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {agendaSummary.todaySessions.map((session) => {
                const meta = SESSION_STATUS_META[session.status];
                const name = session.patientSocialName || session.patientName;
                return (
                  <div
                    key={session.id}
                    className="rounded-2xl border border-border/90 bg-surface-muted/30 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-border-strong transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="rounded-xl bg-surface border border-border px-3 py-1.5 text-center shrink-0">
                        <span className="block font-mono text-sm font-semibold text-foreground tabular-nums">
                          {session.startTime}
                        </span>
                        <span className="block font-mono text-[10px] text-muted-foreground tabular-nums">
                          {session.endTime}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/pacientes/detalhe?id=${session.patientId}`}
                            className="font-semibold text-foreground hover:text-primary truncate"
                          >
                            {name}
                          </Link>
                          <Badge tone={meta.tone}>{meta.shortLabel}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground inline-flex items-center gap-1.5">
                          {session.modality === "ONLINE" ? (
                            <>
                              <Video className="h-3 w-3 text-primary" />
                              Teleconsulta online
                            </>
                          ) : (
                            <>
                              <MapPin className="h-3 w-3 text-terracotta" />
                              Atendimento presencial
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {(() => {
                        const safeTelehealthUrl =
                          session.modality === "ONLINE"
                            ? toSafeHttpsUrl(session.telehealthUrl)
                            : null;
                        return safeTelehealthUrl ? (
                          <a
                            href={safeTelehealthUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Button variant="primary" size="sm">
                              <Video className="h-3.5 w-3.5" />
                              Teleconsulta
                              <ExternalLink className="h-3 w-3" />
                            </Button>
                          </a>
                        ) : null;
                      })()}

                      <Link
                        href={`/pacientes/detalhe?id=${session.patientId}&sessionId=${session.id}&tab=prontuario`}
                      >
                        <Button variant="outline" size="sm">
                          <FilePenLine className="h-3.5 w-3.5" />
                          Evolução
                        </Button>
                      </Link>

                      <Link href={`/agenda?view=day&date=${session.dateKey}`}>
                        <Button variant="ghost" size="sm">
                          Agenda
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Clinical & Financial SVG Analytics + Inactive Patients Retention Alert */}
      <DashboardAnalyticsSection
        analytics={analytics}
        loading={loadingAnalytics}
        inactivityDays={inactivityDays}
        onChangeInactivityDays={setInactivityDays}
      />

      {/* Operational Quick Shortcuts (Replaces MVP Phase Progress Card) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Atalhos do Consultório
          </h2>
          <span className="text-xs text-muted-foreground">
            Fluxos mais usados no dia a dia
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          {DAILY_SHORTCUTS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                href={item.href}
                className="group rounded-2xl border border-border bg-surface p-5 shadow-[var(--shadow-card)] hover:border-primary/40 hover:bg-surface-elevated transition-all flex items-start gap-4"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                      {item.title}
                    </p>
                    <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

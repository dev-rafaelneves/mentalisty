"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  Video,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from "@/components/ui/primitives";
import { listRecentAuditLogs } from "@/lib/audit";
import { formatCentsToBrl } from "@/lib/validators";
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

  if (!workspace) return null;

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
          <Link href="/agenda">
            <Button size="sm">
              <CalendarDays className="h-4 w-4" />
              Abrir agenda
            </Button>
          </Link>
          <Link href="/pacientes/novo">
            <Button variant="outline" size="sm">
              <Plus className="h-4 w-4" />
              Novo paciente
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
                Agenda da Semana
              </span>
              <Badge tone="sage">{agendaSummary.todaySessions.length} hoje</Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {loadingData ? "..." : `${agendaSummary.weekTotalCount} sessões`}
            </p>
            <Link
              href="/agenda"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Ver semana completa
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Pacientes Ativos
              </span>
              <Badge tone="sage">{patientMetrics.withAnamnesis} anamneses</Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {loadingData ? "..." : patientMetrics.active}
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
                Prontuário CFP
              </span>
              <Badge tone="success">
                {clinicalMetrics.privateNotesCount} privadas
              </Badge>
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {loadingData
                ? "..."
                : `${clinicalMetrics.finalizedEvolutionsCount} finalizadas`}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {clinicalMetrics.draftEvolutionsCount} rascunho(s) ·{" "}
              {patientMetrics.withLgpdConsent}/{patientMetrics.total} LGPD ·{" "}
              {recentLogsCount} logs.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Financeiro do Mês
              </span>
              {financeSummary.overdueCents > 0 ? (
                <Badge tone="danger">
                  Atraso {formatCentsToBrl(financeSummary.overdueCents)}
                </Badge>
              ) : (
                <Badge tone="success">Em dia</Badge>
              )}
            </div>
            <p className="font-serif text-2xl font-semibold text-foreground">
              {loadingData
                ? "..."
                : formatCentsToBrl(financeSummary.receivedCents)}
            </p>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                A receber:{" "}
                {formatCentsToBrl(
                  financeSummary.pendingCents + financeSummary.overdueCents,
                )}
              </span>
              <Link
                href="/financeiro"
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              >
                Abrir
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Today's Agenda Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Atendimentos de Hoje
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Acesso rápido às sessões de hoje, teleconsulta e fichas dos pacientes.
              </p>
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
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardBody>
          {loadingData ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Carregando atendimentos...
            </div>
          ) : agendaSummary.todaySessions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">
              Nenhum atendimento agendado para hoje.{" "}
              <Link href="/agenda" className="font-medium text-primary hover:underline">
                Abrir agenda para agendar →
              </Link>
            </p>
          ) : (
            <div className="divide-y divide-border">
              {agendaSummary.todaySessions.map((session) => {
                const meta = SESSION_STATUS_META[session.status];
                const name = session.patientSocialName || session.patientName;
                return (
                  <div
                    key={session.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {session.startTime}
                      </span>
                      <Link
                        href={`/pacientes/detalhe?id=${session.patientId}`}
                        className="font-medium text-foreground hover:text-primary truncate"
                      >
                        {name}
                      </Link>
                      <Badge tone={meta.tone}>{meta.shortLabel}</Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      {session.modality === "ONLINE" && session.telehealthUrl ? (
                        <a
                          href={session.telehealthUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Button variant="outline" size="sm">
                            <Video className="h-3.5 w-3.5" />
                            Teleconsulta
                            <ExternalLink className="h-3 w-3" />
                          </Button>
                        </a>
                      ) : null}
                      <Link href={`/agenda?view=day&date=${session.dateKey}`}>
                        <Button variant="ghost" size="sm">
                          Detalhes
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

      {/* MVP Modules Readiness */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Progresso do Consultório (MVP)
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Fases 0, 1, 2, 3 e 4 ativas 100% no Firebase Spark.
              </p>
            </div>
            <Badge tone="success">MVP Completo · Fase 4</Badge>
          </div>
        </CardHeader>
        <CardBody className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4">
            <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Fase 0 &amp; 1 · Fundação, Pacientes &amp; Anamnese LGPD
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Firestore Rules multi-tenant, onboarding, fichas, arquivamento CFP e link público.
              </p>
            </div>
          </div>

          <Link
            href="/agenda"
            className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 hover:bg-emerald-50/70 transition-colors"
          >
            <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Fase 2 · Agenda Clínica e Recorrência
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Visões Dia/Semana/Mês, recorrência semanal/quinzenal, falta cobrada vs. isenta e WhatsApp.
              </p>
            </div>
          </Link>

          <Link
            href="/pacientes"
            className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 hover:bg-emerald-50/70 transition-colors"
          >
            <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Fase 3 · Prontuário Psicológico &amp; Anotações Privadas (CFP)
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Autosave de rascunhos, travamento imutável com SHA-256/CRP, adendos e Registro Documental separado.
              </p>
            </div>
          </Link>

          <Link
            href="/financeiro"
            className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 hover:bg-emerald-50/70 transition-colors"
          >
            <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Fase 4 · Financeiro, Receita Saúde &amp; PDFs
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Cobrança automática por sessão/pacote, Pix WhatsApp, CSV Receita Saúde, Recibo e Declaração CFP.
              </p>
            </div>
          </Link>
        </CardBody>
      </Card>
    </div>
  );
}

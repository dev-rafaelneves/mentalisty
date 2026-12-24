"use client";

import Link from "next/link";
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  MessageCircle,
  TrendingUp,
  UserCheck,
  UserX,
} from "lucide-react";
import { RevenueExpensesSvgChart } from "@/components/analytics/revenue-expenses-chart";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from "@/components/ui/primitives";
import { formatCentsToBrl } from "@/lib/validators";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import type { ClinicAnalyticsOverview } from "@/modules/analytics/service";
import { formatDateKeyBr } from "@/modules/finance/validators";

const THRESHOLD_OPTIONS = [7, 14, 21, 30] as const;

export function DashboardAnalyticsSection({
  analytics,
  loading,
  inactivityDays,
  onChangeInactivityDays,
}: {
  analytics: ClinicAnalyticsOverview | null;
  loading: boolean;
  inactivityDays: number;
  onChangeInactivityDays: (days: number) => void;
}) {
  const attendance = analytics?.attendance;
  const inactivePatients = analytics?.inactiveActivePatients ?? [];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 6-Month Revenue vs Expenses SVG Chart */}
        <Card className="lg:col-span-2">
          <CardBody className="pt-5 pb-5">
            {loading || !analytics ? (
              <div className="h-[250px] flex items-center justify-center text-xs text-muted-foreground">
                Carregando indicadores financeiros...
              </div>
            ) : (
              <RevenueExpensesSvgChart
                data={analytics.monthlySeries6}
                title="Receita × Despesas (6 meses)"
                subtitle="Regime de caixa (pagamentos recebidos) comparado às despesas ativas do Livro-Caixa."
              />
            )}
          </CardBody>
        </Card>

        {/* Attendance vs No-show & Average Ticket */}
        <Card>
          <CardBody className="pt-5 pb-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
                  Indicadores Clínicos
                </p>
                <Badge tone="sage">
                  {attendance?.evaluatedTotal ?? 0} sessões
                </Badge>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Taxa de Comparecimento
                  </span>
                  <span className="font-mono font-semibold text-foreground tabular-nums">
                    {loading ? "—" : `${attendance?.attendanceRatePct ?? 0}%`}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-surface-muted overflow-hidden flex">
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{
                      width: `${attendance?.attendanceRatePct ?? 0}%`,
                    }}
                  />
                  <div
                    className="h-full bg-terracotta transition-all duration-300"
                    style={{ width: `${attendance?.noShowRatePct ?? 0}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    Realizadas:{" "}
                    <strong className="font-mono text-foreground">
                      {attendance?.completedCount ?? 0}
                    </strong>
                  </span>
                  <span>
                    Faltas:{" "}
                    <strong className="font-mono text-foreground">
                      {(attendance?.noShowChargedCount ?? 0) +
                        (attendance?.noShowWaivedCount ?? 0)}
                    </strong>{" "}
                    ({attendance?.noShowRatePct ?? 0}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-surface-muted/40 p-3.5 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground inline-flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-primary" />
                Ticket Médio
              </span>
              <p className="font-mono text-2xl font-semibold text-foreground tabular-nums">
                {loading
                  ? "—"
                  : formatCentsToBrl(analytics?.averageTicketCents ?? 0)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Ocupação da semana:{" "}
                <strong className="font-mono text-foreground">
                  {analytics?.weeklyOccupancy.occupancyPct ?? 0}%
                </strong>
              </p>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Actionable Inactive Active-Patients Retention Alert */}
      <Card className="overflow-hidden">
        <CardHeader className="py-4 bg-surface-muted/35 border-b border-border/70">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  inactivePatients.length > 0
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                {inactivePatients.length > 0 ? (
                  <UserX className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
              </span>
              <div>
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  Acompanhamento de Continuidade
                </h3>
                <p className="text-xs text-muted-foreground">
                  Pacientes ativos sem próxima sessão agendada há mais de{" "}
                  <strong className="font-mono text-foreground">
                    {inactivityDays} dias
                  </strong>
                  .
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface p-1 shrink-0">
              {THRESHOLD_OPTIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => onChangeInactivityDays(days)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                    inactivityDays === days
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardBody className="py-4">
          {loading ? (
            <p className="text-xs text-muted-foreground py-2">
              Verificando continuidade dos pacientes ativos...
            </p>
          ) : inactivePatients.length === 0 ? (
            <p className="text-xs text-muted-foreground py-1">
              Todos os seus pacientes ativos estão com atendimento recente ou
              sessão futura agendada dentro do limiar de {inactivityDays} dias.
            </p>
          ) : (
            <div className="divide-y divide-border/75">
              {inactivePatients.slice(0, 6).map((item) => {
                const name = item.socialName || item.fullName;
                const firstName = name.split(/\s+/)[0];
                return (
                  <div
                    key={item.patientId}
                    className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/pacientes/detalhe?id=${item.patientId}`}
                          className="text-sm font-semibold text-foreground hover:text-primary"
                        >
                          {name}
                        </Link>
                        <Badge tone="warning">
                          <Clock className="h-3 w-3" />
                          {item.daysSinceLastActivity} dias sem sessão
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {item.lastSessionDateKey
                          ? `Última sessão registrada: ${formatDateKeyBr(item.lastSessionDateKey)}`
                          : "Sem sessão registrada ainda — paciente ativo aguardando agendamento"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Link href="/agenda">
                        <Button type="button" variant="outline" size="sm">
                          <CalendarPlus className="h-3.5 w-3.5" />
                          Agendar
                        </Button>
                      </Link>
                      {item.phoneWhatsapp ? (
                        <a
                          href={buildWhatsAppUrl(
                            item.phoneWhatsapp,
                            `Olá ${firstName}, tudo bem? Passando para saber como você está e se gostaria de combinarmos nosso próximo horário.`,
                          )}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Button type="button" variant="ghost" size="sm">
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </Button>
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

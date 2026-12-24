"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Loader2, TrendingUp } from "lucide-react";
import { RevenueExpensesSvgChart } from "@/components/analytics/revenue-expenses-chart";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
import { formatCentsToBrl } from "@/lib/validators";
import {
  getClinicAnalyticsOverview,
  type ClinicAnalyticsOverview,
} from "@/modules/analytics/service";

function formatMinutesAsHours(mins: number): string {
  const h = (mins / 60).toFixed(1).replace(".", ",");
  return `${h}h`;
}

export function FinanceAnalyticsStrip({
  organizationId,
  refreshVersion,
}: {
  organizationId: string;
  refreshVersion: number;
}) {
  const [analytics, setAnalytics] = useState<ClinicAnalyticsOverview | null>(
    null,
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getClinicAnalyticsOverview(organizationId)
      .then((res) => {
        if (active) setAnalytics(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [organizationId, refreshVersion]);

  if (loading) {
    return (
      <Card>
        <CardBody className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Carregando gráfico de 12 meses e ocupação semanal...
        </CardBody>
      </Card>
    );
  }

  if (!analytics) return null;

  const occ = analytics.weeklyOccupancy;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardBody className="pt-5 pb-5">
          <RevenueExpensesSvgChart
            data={analytics.monthlySeries12}
            title="Evolução Financeira (Últimos 12 Meses)"
            subtitle="Receita bruta recebida × Despesas do Livro-Caixa × Resultado líquido mensal."
          />
        </CardBody>
      </Card>

      <Card>
        <CardBody className="pt-5 pb-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary inline-flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5" />
                Ocupação Semanal
              </span>
              <Badge tone={occ.occupancyPct >= 70 ? "success" : "sage"}>
                {occ.occupancyPct}%
              </Badge>
            </div>

            <div className="h-2.5 w-full rounded-full bg-surface-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${occ.occupancyPct}%` }}
              />
            </div>

            <div className="space-y-1 text-xs text-muted-foreground">
              <div className="flex justify-between">
                <span>Horas atendidas/agendadas</span>
                <strong className="font-mono text-foreground">
                  {formatMinutesAsHours(occ.bookedMinutes)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Bloqueios descontados</span>
                <strong className="font-mono text-foreground">
                  {formatMinutesAsHours(occ.blockedMinutes)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Capacidade líquida semanal</span>
                <strong className="font-mono text-foreground">
                  {formatMinutesAsHours(occ.availableMinutes)}
                </strong>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface-muted/40 p-3.5 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground inline-flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-primary" />
              Ticket Médio · Comparecimento
            </span>
            <p className="font-mono text-xl font-semibold text-foreground tabular-nums">
              {formatCentsToBrl(analytics.averageTicketCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Comparecimento:{" "}
              <strong className="font-mono text-foreground">
                {analytics.attendance.attendanceRatePct}%
              </strong>{" "}
              · Faltas:{" "}
              <strong className="font-mono text-foreground">
                {analytics.attendance.noShowRatePct}%
              </strong>
            </p>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

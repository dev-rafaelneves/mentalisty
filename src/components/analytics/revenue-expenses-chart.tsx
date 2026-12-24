"use client";

import { formatCentsToBrl } from "@/lib/validators";
import type { AnalyticsMonthPoint } from "@/modules/analytics/service";

function formatCompactBrl(cents: number): string {
  const reais = cents / 100;
  if (Math.abs(reais) >= 1000) {
    return `R$ ${(reais / 1000).toFixed(1).replace(".", ",")}k`;
  }
  return `R$ ${Math.round(reais)}`;
}

export function RevenueExpensesSvgChart({
  data,
  title,
  subtitle,
  showNetLine = true,
}: {
  data: AnalyticsMonthPoint[];
  title: string;
  subtitle?: string;
  showNetLine?: boolean;
}) {
  const width = 660;
  const height = 230;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    10_000, // minimum R$ 100 scale so empty charts look crisp
    ...data.flatMap((d) => [d.receivedCents, d.expensesCents, Math.max(0, d.netCents)]),
  );
  // Round max up to clean step
  const step = Math.ceil(maxVal / 4 / 5000) * 5000 || 5000;
  const yMax = step * 4;
  const ticks = [0, step, step * 2, step * 3, yMax];

  const slotW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(20, Math.max(8, slotW * 0.28));
  const barGap = 4;

  const getY = (cents: number) => {
    const clamped = Math.max(0, Math.min(yMax, cents));
    return padTop + plotH - (clamped / yMax) * plotH;
  };

  const netPoints = data.map((d, idx) => {
    const cx = padLeft + idx * slotW + slotW / 2;
    const cy = getY(Math.max(0, d.netCents));
    return { x: cx, y: cy, d };
  });

  const netPath = netPoints
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-serif text-lg font-semibold text-foreground">
            {title}
          </h3>
          {subtitle ? (
            <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-primary" />
            Receita
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: "#b86f49" }}
            />
            Despesas
          </span>
          {showNetLine ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              Líquido
            </span>
          ) : null}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={title}
          className="w-full min-w-[360px] h-auto"
        >
          {/* Horizontal grid lines */}
          {ticks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={tick === 0 ? 0.2 : 0.1}
                  strokeDasharray={tick === 0 ? undefined : "3 4"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="currentColor"
                  opacity={0.6}
                  className="font-mono"
                >
                  {formatCompactBrl(tick)}
                </text>
              </g>
            );
          })}

          {/* Grouped bars */}
          {data.map((d, idx) => {
            const centerX = padLeft + idx * slotW + slotW / 2;
            const revX = centerX - barW - barGap / 2;
            const expX = centerX + barGap / 2;
            const revY = getY(d.receivedCents);
            const expY = getY(d.expensesCents);
            const baseY = getY(0);
            const revH = Math.max(0, baseY - revY);
            const expH = Math.max(0, baseY - expY);

            return (
              <g key={d.monthKey}>
                <rect
                  x={revX}
                  y={revY}
                  width={barW}
                  height={revH}
                  rx={3}
                  fill="var(--primary)"
                  fillOpacity={0.9}
                >
                  <title>{`${d.monthShort} — Receita: ${formatCentsToBrl(d.receivedCents)}`}</title>
                </rect>
                <rect
                  x={expX}
                  y={expY}
                  width={barW}
                  height={expH}
                  rx={3}
                  fill="#b86f49"
                  fillOpacity={0.85}
                >
                  <title>{`${d.monthShort} — Despesas: ${formatCentsToBrl(d.expensesCents)}`}</title>
                </rect>
                <text
                  x={centerX}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="currentColor"
                  opacity={0.68}
                  className="font-mono"
                >
                  {d.monthShort}
                </text>
              </g>
            );
          })}

          {/* Net result line */}
          {showNetLine && netPoints.length > 1 ? (
            <g>
              <path
                d={netPath}
                fill="none"
                stroke="#15803d"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity={0.85}
              />
              {netPoints.map((pt) => (
                <circle
                  key={`net-${pt.d.monthKey}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={3.2}
                  fill="#15803d"
                  stroke="var(--surface)"
                  strokeWidth={1.5}
                >
                  <title>{`${pt.d.monthShort} — Resultado Líquido: ${formatCentsToBrl(pt.d.netCents)}`}</title>
                </circle>
              ))}
            </g>
          ) : null}
        </svg>
      </div>
    </div>
  );
}

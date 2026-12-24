"use client";

import type {
  ClinicalAssessmentDoc,
  ClinicalScaleCode,
} from "@/lib/firebase/types";
import { formatDateKeyBr } from "@/modules/finance/validators";

interface SeriesSpec {
  key: string;
  label: string;
  stroke: string;
  getValue: (doc: ClinicalAssessmentDoc) => number;
}

const SERIES_BY_SCALE: Record<
  ClinicalScaleCode,
  { maxY: number; ticks: number[]; series: SeriesSpec[] }
> = {
  PHQ9: {
    maxY: 27,
    ticks: [0, 5, 10, 15, 20, 27],
    series: [
      {
        key: "total",
        label: "PHQ-9 (0–27)",
        stroke: "var(--primary)",
        getValue: (d) => d.totalScore ?? 0,
      },
    ],
  },
  GAD7: {
    maxY: 21,
    ticks: [0, 5, 10, 15, 21],
    series: [
      {
        key: "total",
        label: "GAD-7 (0–21)",
        stroke: "#b86f49",
        getValue: (d) => d.totalScore ?? 0,
      },
    ],
  },
  DASS21: {
    maxY: 42,
    ticks: [0, 10, 20, 30, 42],
    series: [
      {
        key: "depression",
        label: "Depressão",
        stroke: "#1f4e42",
        getValue: (d) =>
          d.subscales.find((s) => s.key === "depression")?.score ?? 0,
      },
      {
        key: "anxiety",
        label: "Ansiedade",
        stroke: "#b86f49",
        getValue: (d) =>
          d.subscales.find((s) => s.key === "anxiety")?.score ?? 0,
      },
      {
        key: "stress",
        label: "Estresse",
        stroke: "#52796f",
        getValue: (d) =>
          d.subscales.find((s) => s.key === "stress")?.score ?? 0,
      },
    ],
  },
};

export function LongitudinalScaleChart({
  scaleCode,
  assessments,
}: {
  scaleCode: ClinicalScaleCode;
  assessments: ClinicalAssessmentDoc[];
}) {
  const completed = assessments
    .filter((a) => a.scaleCode === scaleCode && a.status === "COMPLETED")
    .slice()
    .sort((a, b) => {
      if (a.appliedDate !== b.appliedDate) {
        return a.appliedDate.localeCompare(b.appliedDate);
      }
      return a.createdAt.localeCompare(b.createdAt);
    });

  if (completed.length === 0) {
    return null;
  }

  const spec = SERIES_BY_SCALE[scaleCode];
  const width = 640;
  const height = 220;
  const padLeft = 40;
  const padRight = 24;
  const padTop = 18;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx: number) => {
    if (completed.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (completed.length - 1)) * plotW;
  };
  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(spec.maxY, val));
    return padTop + plotH - (clamped / spec.maxY) * plotH;
  };

  return (
    <div className="rounded-2xl border border-border bg-surface p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
          Evolução Longitudinal ({completed.length}{" "}
          {completed.length === 1 ? "aplicação" : "aplicações"})
        </p>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          {spec.series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: s.stroke }}
              />
              {s.label}
            </span>
          ))}
          {scaleCode === "PHQ9" ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-600" />
              Item 9 &gt; 0
            </span>
          ) : null}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Gráfico longitudinal da escala ${scaleCode}`}
          className="w-full min-w-[340px] h-auto"
        >
          {/* Horizontal grid lines & Y axis labels */}
          {spec.ticks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={0.12}
                  strokeDasharray={tick === 0 ? undefined : "3 4"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="currentColor"
                  opacity={0.6}
                  className="font-mono"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Series paths & points */}
          {spec.series.map((series) => {
            const points = completed.map((doc, idx) => ({
              x: getX(idx),
              y: getY(series.getValue(doc)),
              value: series.getValue(doc),
              doc,
            }));

            const pathD = points
              .map(
                (pt, i) =>
                  `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
              )
              .join(" ");

            return (
              <g key={series.key}>
                {points.length > 1 ? (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={series.stroke}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null}

                {points.map((pt) => {
                  const isRisk =
                    scaleCode === "PHQ9" && pt.doc.riskAlertTriggered;
                  return (
                    <g key={`${series.key}-${pt.doc.id}`}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isRisk ? 5.5 : 4.2}
                        fill={isRisk ? "#dc2626" : series.stroke}
                        stroke="var(--surface)"
                        strokeWidth={2}
                      >
                        <title>
                          {`${formatDateKeyBr(pt.doc.appliedDate)} · ${series.label}: ${pt.value}`}
                        </title>
                      </circle>
                      <text
                        x={pt.x}
                        y={pt.y - 9}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={600}
                        fill="currentColor"
                        className="font-mono"
                      >
                        {pt.value}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* X-axis date labels */}
          {completed.map((doc, idx) => (
            <text
              key={`x-${doc.id}`}
              x={getX(idx)}
              y={height - 10}
              textAnchor="middle"
              fontSize="10"
              fill="currentColor"
              opacity={0.65}
              className="font-mono"
            >
              {formatDateKeyBr(doc.appliedDate).slice(0, 5)}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}

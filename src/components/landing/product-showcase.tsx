"use client";

import { useState } from "react";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Download,
  FileBadge2,
  FileCheck2,
  FileLock2,
  FileSignature,
  FileSpreadsheet,
  Lock,
  MessageCircle,
  Repeat,
  ShieldCheck,
  Video,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type ShowcaseTab = "agenda" | "prontuario" | "documentos" | "financeiro";

const TABS: Array<{
  id: ShowcaseTab;
  label: string;
  subtitle: string;
  icon: typeof CalendarDays;
}> = [
  {
    id: "agenda",
    label: "Agenda & .ics CFP",
    subtitle: "Bloqueios, recorrência e iniciais",
    icon: CalendarDays,
  },
  {
    id: "prontuario",
    label: "Prontuário & Escalas",
    subtitle: "SHA-256, Notas Privadas e PHQ-9",
    icon: FileCheck2,
  },
  {
    id: "documentos",
    label: "Contrato & Docs CFP",
    subtitle: "Aceite LGPD e PDFs Art. 9–14",
    icon: FileSignature,
  },
  {
    id: "financeiro",
    label: "Livro-Caixa & IRPF",
    subtitle: "Pix, Receita Saúde e Resumo Anual",
    icon: Wallet,
  },
];

export function ProductShowcase() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("prontuario");

  return (
    <div className="space-y-5">
      {/* Tab Selector */}
      <div
        role="tablist"
        aria-label="Prévia interativa das telas do Mentalisty"
        className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all cursor-pointer",
                active
                  ? "border-primary/40 bg-surface shadow-[var(--shadow-card)] ring-1 ring-primary/15"
                  : "border-border/80 bg-surface/55 hover:bg-surface hover:border-border-strong",
              )}
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-surface-muted text-muted-foreground",
                )}
              >
                <Icon className="h-4.5 w-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  {tab.label}
                </span>
                <span className="block text-xs text-muted-foreground mt-0.5 truncate">
                  {tab.subtitle}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Elevated App Window Preview */}
      <div className="rounded-3xl border border-border bg-surface shadow-[var(--shadow-elevated)] overflow-hidden">
        {/* Subtle Window Chrome */}
        <div className="flex items-center justify-between gap-4 border-b border-border bg-surface-muted/55 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
          </div>
          <span className="font-mono text-[11px] text-muted-foreground truncate">
            mentalisty.web.app /{" "}
            {activeTab === "agenda"
              ? "agenda"
              : activeTab === "prontuario"
                ? "pacientes/detalhe?tab=prontuario"
                : activeTab === "documentos"
                  ? "pacientes/detalhe?tab=documentos"
                  : "financeiro"}
          </span>
          <Badge tone="sage" className="hidden sm:inline-flex">
            <ShieldCheck className="h-3 w-3" />
            Consultório Isolado
          </Badge>
        </div>

        {/* Window Body */}
        <div className="p-5 sm:p-7 bg-background/45">
          {activeTab === "agenda" ? (
            <div className="grid gap-5 lg:grid-cols-5">
              {/* Left: Day/Week Schedule with Schedule Block */}
              <div className="lg:col-span-3 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                      Terça-feira · Visão Semanal
                    </p>
                    <h3 className="font-serif text-lg font-semibold text-foreground">
                      Atendimentos &amp; Bloqueios
                    </h3>
                  </div>
                  <Badge tone="terracotta">Exportar .ics (CFP)</Badge>
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      time: "09:00",
                      end: "09:50",
                      patient: "Helena Duarte",
                      status: "Realizada",
                      tone: "success" as const,
                      modality: "Online",
                      recurring: true,
                    },
                    {
                      time: "10:00",
                      end: "10:50",
                      patient: "Rafael Nogueira",
                      status: "Confirmada",
                      tone: "sage" as const,
                      modality: "Online",
                      recurring: true,
                      selected: true,
                    },
                  ].map((item) => (
                    <div
                      key={item.time}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors",
                        item.selected
                          ? "border-primary/45 bg-surface shadow-xs ring-1 ring-primary/15"
                          : "border-border bg-surface/80",
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="font-mono text-xs font-semibold text-foreground tabular-nums bg-surface-muted px-2.5 py-1.5 rounded-lg">
                          {item.time}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {item.patient}
                          </p>
                          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                            <span>
                              {item.time}–{item.end} · {item.modality}
                            </span>
                            {item.recurring ? (
                              <span className="inline-flex items-center gap-0.5 text-primary">
                                <Repeat className="h-2.5 w-2.5" />
                                Semanal
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </div>
                      <Badge tone={item.tone}>{item.status}</Badge>
                    </div>
                  ))}

                  {/* Blocked slot */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-border-strong bg-surface-muted/55 p-3.5">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums bg-surface px-2.5 py-1 rounded-lg">
                        12:00
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-foreground">
                          Horário de Almoço · Bloqueio Recorrente
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          12:00–13:30 · Protegido contra novos agendamentos
                        </p>
                      </div>
                    </div>
                    <Badge tone="neutral">Bloqueado</Badge>
                  </div>
                </div>
              </div>

              {/* Right: Quick Action Drawer Snapshot */}
              <div className="lg:col-span-2 rounded-2xl border border-border bg-surface p-4 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <Badge tone="sage" className="mb-1.5">
                      Sessão Selecionada
                    </Badge>
                    <p className="font-serif text-base font-semibold text-foreground">
                      Rafael Nogueira
                    </p>
                    <p className="font-mono text-xs text-muted-foreground mt-0.5">
                      10:00–10:50 · R$ 220,00
                    </p>
                  </div>
                  <Badge tone="success">Confirmada</Badge>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-xl bg-primary px-3.5 py-2.5 font-medium text-primary-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Video className="h-3.5 w-3.5" />
                      Abrir sala de teleconsulta
                    </span>
                    <span className="text-[10px] opacity-80">1 clique</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted/50 px-3 py-2 font-medium text-foreground">
                      <MessageCircle className="h-3.5 w-3.5 text-primary" />
                      Lembrete Pix
                    </div>
                    <div className="flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted/50 px-3 py-2 font-medium text-foreground">
                      <FileCheck2 className="h-3.5 w-3.5 text-primary" />
                      Evolução
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/35 px-3 py-2 text-muted-foreground">
                    <span>Google / Apple Calendar (.ics)</span>
                    <span className="font-mono text-[10px] text-primary">
                      Sigilo: R.N.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "prontuario" ? (
            <div className="grid gap-5 lg:grid-cols-5">
              {/* Official Prontuário Psicológico */}
              <div className="lg:col-span-3 rounded-2xl border border-border bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="success">
                        <Lock className="h-3 w-3" />
                        Finalizada · Imutável
                      </Badge>
                      <Badge tone="sage">Modelo SOAP / TCC</Badge>
                    </div>
                    <h3 className="mt-2 font-serif text-lg font-semibold text-foreground">
                      Prontuário Psicológico — Sessão 14
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-muted-foreground">
                    18/12/2026
                  </span>
                </div>

                <div className="space-y-2.5 text-xs sm:text-sm text-foreground/90 leading-relaxed">
                  <div className="rounded-xl bg-surface-muted/60 px-3 py-2 text-xs">
                    <strong className="text-foreground">Procedimentos:</strong>{" "}
                    Escuta clínica, psicoeducação sobre manejo de estresse e
                    revisão de metas terapêuticas.
                  </div>
                  <p>
                    Paciente relata melhora consistente na qualidade do sono e
                    maior clareza ao estabelecer limites na rotina profissional.
                    Mantida periodicidade semanal.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
                  <span>Assinado por Dra. Clara Nogueira · CRP 06/123456</span>
                  <span className="inline-flex items-center gap-1 font-mono text-primary">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    SHA-256: 9f4c2b81e7a0
                  </span>
                </div>
              </div>

              {/* Longitudinal Scales + Private Notes Snapshot */}
              <div className="lg:col-span-2 space-y-3.5">
                <div className="rounded-2xl border border-border bg-surface p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="sage">
                      <Activity className="h-3 w-3" />
                      Escala GAD-7 · Evolução
                    </Badge>
                    <span className="font-mono text-xs font-semibold text-primary">
                      14 → 6 (Leve)
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 260 66"
                    className="w-full h-14"
                    aria-hidden="true"
                  >
                    <path
                      d="M 16 14 L 96 24 L 176 42 L 244 50"
                      fill="none"
                      stroke="var(--primary)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    {[
                      [16, 14],
                      [96, 24],
                      [176, 42],
                      [244, 50],
                    ].map(([cx, cy], idx) => (
                      <circle
                        key={idx}
                        cx={cx}
                        cy={cy}
                        r="4"
                        fill="var(--primary)"
                      />
                    ))}
                  </svg>
                  <p className="text-[11px] text-muted-foreground">
                    PHQ-9 (com alerta item 9), GAD-7 e DASS-21 em sessão ou via
                    link seguro.
                  </p>
                </div>

                <div className="rounded-2xl border border-amber-300/60 dark:border-amber-700/50 bg-amber-50/45 dark:bg-amber-950/25 p-4 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Badge tone="warning">
                      <FileLock2 className="h-3 w-3" />
                      Anotações Privadas
                    </Badge>
                    <Badge tone="neutral">Nunca exportadas</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Coleção separada protegida pelo seu UID no Firestore —
                    invisível em qualquer PDF oficial.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "documentos" ? (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-surface p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="success">
                    <Lock className="h-3 w-3" />
                    Contrato Assinado · LGPD
                  </Badge>
                  <span className="font-mono text-xs text-primary">
                    CTR-8A41D2F0
                  </span>
                </div>
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  Contrato Terapêutico Digital
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Modelo personalizável com honorários, política de faltas,
                  sigilo CFP e telepsicologia. Enviado sozinho ou encadeado ao
                  final da Anamnese, com aceite por CPF, timestamp e selo
                  SHA-256.
                </p>
                <div className="rounded-xl bg-surface-muted/55 px-3 py-2 text-[11px] font-mono text-foreground flex items-center justify-between">
                  <span>PDF Editorial M + Ψ</span>
                  <span className="text-emerald-700 dark:text-emerald-300">
                    SHA-256 Íntegro ✓
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="sage">
                    <FileBadge2 className="h-3 w-3" />
                    Res. CFP nº 06/2019
                  </Badge>
                  <Badge tone="neutral">5 documentos</Badge>
                </div>
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  Documentos Psicológicos Oficiais
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    "Declaração (Art. 9º)",
                    "Atestado (Art. 10)",
                    "Relatório (Art. 11)",
                    "Laudo (Art. 13 · 6 itens)",
                    "Parecer (Art. 14 · 5 itens)",
                    "Recibo Simples (PDF)",
                  ].map((docLabel) => (
                    <div
                      key={docLabel}
                      className="rounded-xl border border-border bg-surface-muted/45 px-2.5 py-2 font-medium text-foreground flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{docLabel}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "financeiro" ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-surface p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Recebido no mês
                  </p>
                  <p className="mt-1 font-mono text-xl font-semibold text-foreground tabular-nums">
                    R$ 6.420,00
                  </p>
                  <p className="text-[11px] text-primary mt-0.5">
                    Regime de caixa · Receita Saúde
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-surface p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Dedutíveis Livro-Caixa
                  </p>
                  <p className="mt-1 font-mono text-xl font-semibold text-foreground tabular-nums">
                    R$ 1.380,00
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Fixas repetidas em 1 clique
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-surface p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Resumo Anual (IRPF)
                  </p>
                  <p className="mt-1 font-mono text-xl font-semibold text-foreground tabular-nums">
                    12 meses
                  </p>
                  <p className="text-[11px] text-primary mt-0.5">
                    CSV + PDF M + Ψ para o contador
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-surface overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                    <FileSpreadsheet className="h-4 w-4 text-primary" />
                    Apoio ao Receita Saúde &amp; Livro-Caixa (Carnê-Leão)
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground">
                    <Download className="h-3 w-3" />
                    CSV &amp; PDF Anual
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-muted/60 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2 font-medium">Pagamento</th>
                        <th className="px-4 py-2 font-medium">Valor</th>
                        <th className="px-4 py-2 font-medium">CPF Pagador</th>
                        <th className="px-4 py-2 font-medium">
                          CPF Beneficiário
                        </th>
                        <th className="px-4 py-2 font-medium text-right">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      <tr>
                        <td className="px-4 py-2.5 font-mono">12/12/2026</td>
                        <td className="px-4 py-2.5 font-mono font-semibold">
                          R$ 220,00
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          321.***.***-04
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          321.***.***-04
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Badge tone="success">
                            <CheckCircle2 className="h-3 w-3" />
                            Receita Saúde ✓
                          </Badge>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-mono">15/12/2026</td>
                        <td className="px-4 py-2.5 font-mono font-semibold">
                          R$ 800,00
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          118.***.***-90
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          459.***.***-12
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Badge tone="terracotta">Pacote 4 sessões</Badge>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

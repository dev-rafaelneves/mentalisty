"use client";

import { useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Download,
  FileBadge2,
  FileCheck2,
  FileLock2,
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

type ShowcaseTab = "agenda" | "prontuario" | "financeiro";

const TABS: Array<{
  id: ShowcaseTab;
  label: string;
  subtitle: string;
  icon: typeof CalendarDays;
}> = [
  {
    id: "agenda",
    label: "Agenda Clínica",
    subtitle: "Recorrência, WhatsApp e teleconsulta",
    icon: CalendarDays,
  },
  {
    id: "prontuario",
    label: "Prontuário CFP",
    subtitle: "Imutável com SHA-256 + Notas Privadas",
    icon: FileCheck2,
  },
  {
    id: "financeiro",
    label: "Financeiro & Receita Saúde",
    subtitle: "Pix em 1 clique, pacotes e CSV",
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
        className="grid gap-2.5 sm:grid-cols-3"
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
                ? "pacientes/detalhe"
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
              {/* Left: Day/Week Schedule */}
              <div className="lg:col-span-3 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                      Terça-feira · Visão Semanal
                    </p>
                    <h3 className="font-serif text-lg font-semibold text-foreground">
                      Atendimentos de Hoje
                    </h3>
                  </div>
                  <Badge tone="terracotta">4 sessões</Badge>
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
                    {
                      time: "14:00",
                      end: "14:50",
                      patient: "Beatriz S. Almeida",
                      status: "Falta (Cobrada)",
                      tone: "warning" as const,
                      modality: "Presencial",
                      recurring: false,
                    },
                    {
                      time: "16:00",
                      end: "16:50",
                      patient: "Lucas Ferreira",
                      status: "Agendada",
                      tone: "neutral" as const,
                      modality: "Online",
                      recurring: true,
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
                      Abrir sala Google Meet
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
                  <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted/35 px-3 py-2 text-muted-foreground">
                    <FileBadge2 className="h-3.5 w-3.5 text-terracotta shrink-0" />
                    Declaração de Comparecimento (PDF · CFP)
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
                      <Badge tone="sage">CFP Res. nº 01/2009</Badge>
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

                {/* Chronological Addendum */}
                <div className="rounded-xl border border-terracotta/25 bg-terracotta-soft/70 p-3 text-xs space-y-1">
                  <p className="font-semibold text-terracotta-foreground">
                    Adendo cronológico · 19/12/2026 09:15 · CRP 06/123456
                  </p>
                  <p className="text-foreground/85">
                    Emitida declaração de comparecimento a pedido do paciente,
                    sem registro de diagnóstico (Res. CFP nº 06/2019).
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

              {/* Physically Separated Private Notes */}
              <div className="lg:col-span-2 rounded-2xl border border-amber-300/60 dark:border-amber-700/50 bg-amber-50/45 dark:bg-amber-950/25 p-5 space-y-3.5 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="warning">
                      <FileLock2 className="h-3 w-3" />
                      Anotações Privadas
                    </Badge>
                    <Badge tone="neutral">Não Exportável</Badge>
                  </div>
                  <h3 className="font-serif text-base font-semibold text-foreground">
                    Registro Documental Exclusivo
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Coleção fisicamente separada (<code>private_notes</code>),
                    protegida pelo seu UID nas regras do banco. Nunca aparece no
                    PDF oficial do prontuário.
                  </p>
                  <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-surface p-3 text-xs text-foreground/90 space-y-2">
                    <div className="flex flex-wrap gap-1">
                      <span className="rounded-full bg-amber-100/80 dark:bg-amber-900/50 px-2 py-0.5 text-[10px] font-medium text-amber-950 dark:text-amber-200">
                        Hipótese clínica
                      </span>
                      <span className="rounded-full bg-amber-100/80 dark:bg-amber-900/50 px-2 py-0.5 text-[10px] font-medium text-amber-950 dark:text-amber-200">
                        Próxima sessão
                      </span>
                    </div>
                    <p className="leading-relaxed">
                      Retomar fala sobre perfeccionismo familiar e observar
                      padrão de autocrítica diante de prazos curtos.
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  Acesso restrito exclusivamente ao psicólogo autor
                </p>
              </div>
            </div>
          ) : null}

          {activeTab === "financeiro" ? (
            <div className="space-y-4">
              {/* Mini KPI Row */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-surface p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Recebido no mês
                  </p>
                  <p className="mt-1 font-mono text-xl font-semibold text-foreground tabular-nums">
                    R$ 6.420,00
                  </p>
                  <p className="text-[11px] text-success mt-0.5">
                    Regime de caixa · 29 lançamentos
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-surface p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    A receber (Pendente)
                  </p>
                  <p className="mt-1 font-mono text-xl font-semibold text-foreground tabular-nums">
                    R$ 840,00
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Cobrança Pix pronta via WhatsApp
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-surface p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Receita Saúde
                  </p>
                  <p className="mt-1 font-mono text-xl font-semibold text-foreground tabular-nums">
                    29 / 29
                  </p>
                  <p className="text-[11px] text-primary mt-0.5">
                    CPF pagador e beneficiário prontos
                  </p>
                </div>
              </div>

              {/* Receita Saúde Table Snapshot */}
              <div className="rounded-2xl border border-border bg-surface overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                    <FileSpreadsheet className="h-4 w-4 text-primary" />
                    Apoio ao Receita Saúde (Carnê-Leão / PF)
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground">
                    <Download className="h-3 w-3" />
                    Exportar CSV
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-muted/60 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2 font-medium">Pagamento</th>
                        <th className="px-4 py-2 font-medium">Valor</th>
                        <th className="px-4 py-2 font-medium">CPF Pagador</th>
                        <th className="px-4 py-2 font-medium">CPF Beneficiário</th>
                        <th className="px-4 py-2 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      <tr>
                        <td className="px-4 py-2.5 font-mono">12/12/2026</td>
                        <td className="px-4 py-2.5 font-mono font-semibold">R$ 220,00</td>
                        <td className="px-4 py-2.5 font-mono">321.***.***-04</td>
                        <td className="px-4 py-2.5 font-mono">321.***.***-04</td>
                        <td className="px-4 py-2.5 text-right">
                          <Badge tone="success">
                            <CheckCircle2 className="h-3 w-3" />
                            Lançado
                          </Badge>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-mono">15/12/2026</td>
                        <td className="px-4 py-2.5 font-mono font-semibold">R$ 800,00</td>
                        <td className="px-4 py-2.5 font-mono">118.***.***-90</td>
                        <td className="px-4 py-2.5 font-mono">459.***.***-12</td>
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

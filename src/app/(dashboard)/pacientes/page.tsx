"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  ChevronRight,
  ClipboardCheck,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Users,
  Video,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Badge, Button, Card, CardBody } from "@/components/ui/primitives";
import { formatCentsToBrl, formatPhoneBr } from "@/lib/validators";
import {
  getPendingBalancesByPatient,
  type PatientPendingBalance,
} from "@/modules/finance/service";
import {
  getPatientMetrics,
  listPatients,
  type PatientListItem,
  type PatientMetrics,
} from "@/modules/patients/service";

const STATUS_TABS = [
  { key: "ALL", label: "Todos" },
  { key: "ACTIVE", label: "Ativos" },
  { key: "PAUSED", label: "Pausados" },
  { key: "ARCHIVED", label: "Arquivados" },
] as const;

const STATUS_BADGE = {
  ACTIVE: { label: "Ativo", tone: "success" as const },
  PAUSED: { label: "Pausado", tone: "warning" as const },
  ARCHIVED: { label: "Arquivado", tone: "neutral" as const },
};

function getPatientInitials(
  fullName: string,
  socialName: string | null,
): string {
  const source = (socialName || fullName).trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? `${count} ${singular}` : `${count} ${plural}`;
}

export default function PatientsPage() {
  const { workspace } = useAuth();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "PAUSED" | "ARCHIVED"
  >("ACTIVE");
  const [patientsList, setPatientsList] = useState<PatientListItem[]>([]);
  const [pendingBalances, setPendingBalances] = useState<
    Record<string, PatientPendingBalance>
  >({});
  const [metrics, setMetrics] = useState<PatientMetrics>({
    total: 0,
    active: 0,
    paused: 0,
    archived: 0,
    withLgpdConsent: 0,
    withAnamnesis: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!workspace) return;
    let active = true;
    setLoading(true);

    Promise.all([
      listPatients(workspace.organization.id, { search, status: statusFilter }),
      getPatientMetrics(workspace.organization.id),
      getPendingBalancesByPatient(workspace.organization.id),
    ])
      .then(([list, m, balances]) => {
        if (!active) return;
        setPatientsList(list);
        setMetrics(m);
        setPendingBalances(balances);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [workspace, search, statusFilter]);

  if (!workspace) return null;

  const tabCount = (key: (typeof STATUS_TABS)[number]["key"]) => {
    if (key === "ALL") return metrics.total;
    if (key === "ACTIVE") return metrics.active;
    if (key === "PAUSED") return metrics.paused;
    return metrics.archived;
  };

  return (
    <div className="space-y-6">
      {/* Editorial Header */}
      <section className="rounded-3xl border border-border bg-surface bg-editorial-atmosphere p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
              Cadastro Clínico
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
              Pacientes
            </h1>
            <p className="text-sm text-muted-foreground">
              Fichas cadastrais, anamnese inicial, termo LGPD e prontuário sob
              guarda do consultório.
            </p>
          </div>

          <Link href="/pacientes/novo" className="shrink-0">
            <Button size="md">
              <Plus className="h-4 w-4" />
              Novo paciente
            </Button>
          </Link>
        </div>
      </section>

      {/* Metrics Strip */}
      <div className="grid gap-3.5 grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="pt-5 pb-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Ativos
              </p>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Users className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="font-serif text-3xl font-semibold text-foreground tabular-nums">
              {metrics.active}
            </p>
            <p className="text-xs text-muted-foreground">
              {metrics.paused > 0
                ? `${pluralize(metrics.paused, "pausado", "pausados")}`
                : "Em acompanhamento regular"}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-5 pb-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Anamnese
              </p>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <ClipboardCheck className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="font-serif text-3xl font-semibold text-foreground tabular-nums">
              {metrics.withAnamnesis}
            </p>
            <p className="text-xs text-muted-foreground">
              {metrics.total > 0
                ? `de ${pluralize(metrics.total, "ficha", "fichas")}`
                : "Preenchidas no consultório"}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-5 pb-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Termo LGPD
              </p>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="font-serif text-3xl font-semibold text-foreground tabular-nums">
              {metrics.withLgpdConsent}
            </p>
            <p className="text-xs text-muted-foreground">
              {metrics.total > 0
                ? `${Math.round((metrics.withLgpdConsent / metrics.total) * 100)}% com aceite registrado`
                : "Aceites digitais registrados"}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="pt-5 pb-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Total (CFP)
              </p>
              <Badge tone="neutral">5 anos</Badge>
            </div>
            <p className="font-serif text-3xl font-semibold text-foreground tabular-nums">
              {metrics.total}
            </p>
            <p className="text-xs text-muted-foreground">
              {metrics.archived > 0
                ? `${pluralize(metrics.archived, "arquivado", "arquivados")}`
                : "Inclui fichas arquivadas"}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Search & Status Filters + List */}
      <Card>
        <CardBody className="pt-5 space-y-4">
          <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome completo ou nome social..."
                className="flex h-10 w-full rounded-xl border border-border bg-surface pl-10 pr-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
              />
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface-muted/60 p-1">
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                const count = tabCount(tab.key);
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? "bg-primary text-primary-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? "opacity-85" : "text-muted-foreground/80"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground border-t border-border/70">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Carregando pacientes...
            </div>
          ) : patientsList.length === 0 ? (
            <div className="py-14 text-center space-y-3 border-t border-border/70">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                <Users className="h-6 w-6" />
              </div>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                {search
                  ? "Nenhum paciente encontrado para essa busca"
                  : "Nenhum paciente nesta visualização"}
              </h2>
              <p className="mx-auto max-w-md text-sm text-muted-foreground">
                {search
                  ? "Tente buscar por outro nome ou limpar o filtro de status."
                  : "Cadastre seu primeiro paciente e gere o link seguro de anamnese inicial com aceite LGPD."}
              </p>
              {!search ? (
                <div className="pt-1">
                  <Link href="/pacientes/novo">
                    <Button>
                      <Plus className="h-4 w-4" />
                      Cadastrar paciente
                    </Button>
                  </Link>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="divide-y divide-border/80 border-t border-border/70">
              {patientsList.map((patient) => {
                const st = STATUS_BADGE[patient.status];
                const initials = getPatientInitials(
                  patient.fullName,
                  patient.socialName,
                );
                const balance = pendingBalances[patient.id];
                const totalPendingCents =
                  (balance?.pendingCents ?? 0) + (balance?.overdueCents ?? 0);

                return (
                  <Link
                    key={patient.id}
                    href={`/pacientes/detalhe?id=${patient.id}`}
                    className="group py-3.5 px-3 -mx-3 rounded-2xl flex items-center justify-between gap-4 hover:bg-surface-muted/65 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground font-serif text-sm font-semibold ring-1 ring-primary/15 group-hover:ring-primary/30 transition-all">
                        {initials}
                      </span>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-foreground truncate group-hover:text-primary transition-colors">
                            {patient.socialName
                              ? `${patient.socialName} (${patient.fullName})`
                              : patient.fullName}
                          </p>
                          <Badge tone={st.tone}>{st.label}</Badge>
                          {totalPendingCents > 0 ? (
                            <Badge
                              tone={
                                balance.overdueCount > 0 ? "danger" : "warning"
                              }
                            >
                              <Wallet className="h-3 w-3" />
                              <span className="font-mono">
                                {balance.overdueCount > 0
                                  ? `Atraso ${formatCentsToBrl(totalPendingCents)}`
                                  : `Pendente ${formatCentsToBrl(totalPendingCents)}`}
                              </span>
                            </Badge>
                          ) : null}
                          {patient.lgpdConsentAt ? (
                            <Badge tone="sage">
                              <ShieldCheck className="h-3 w-3" />
                              LGPD
                            </Badge>
                          ) : (
                            <Badge tone="warning">Sem LGPD</Badge>
                          )}
                          {patient.hasAnamnesis ? (
                            <Badge tone="neutral">
                              <ClipboardCheck className="h-3 w-3" />
                              Anamnese
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            {patient.defaultModality === "ONLINE" ? (
                              <Video className="h-3 w-3 text-primary/80" />
                            ) : (
                              <Building2 className="h-3 w-3 text-primary/80" />
                            )}
                            {patient.defaultModality === "ONLINE"
                              ? "Online"
                              : "Presencial"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {patient.billingMode === "PER_SESSION"
                              ? "Por sessão"
                              : "Pacote / Mensalidade"}
                          </span>
                          {patient.defaultSessionPriceCents !== null ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-foreground/80">
                                {formatCentsToBrl(
                                  patient.defaultSessionPriceCents,
                                )}
                              </span>
                            </>
                          ) : null}
                          {patient.phoneWhatsapp ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">
                                {formatPhoneBr(patient.phoneWhatsapp)}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 group-hover:translate-x-0.5 group-hover:text-foreground transition-all" />
                  </Link>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

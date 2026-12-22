import Link from "next/link";
import {
  ChevronRight,
  ClipboardCheck,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardBody,
} from "@/components/ui/primitives";
import { requireSessionContext } from "@/lib/session";
import { formatCentsToBrl } from "@/lib/validators";
import {
  getPatientMetrics,
  listPatients,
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

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const ctx = await requireSessionContext({ redirectOnUnauth: true });
  const params = await searchParams;
  const search = params.q?.trim() ?? "";
  const rawStatus = params.status ?? "ACTIVE";
  const statusFilter = (
    ["ALL", "ACTIVE", "PAUSED", "ARCHIVED"].includes(rawStatus)
      ? rawStatus
      : "ACTIVE"
  ) as "ALL" | "ACTIVE" | "PAUSED" | "ARCHIVED";

  const [patientsList, metrics] = await Promise.all([
    listPatients(ctx.organizationId, { search, status: statusFilter }),
    getPatientMetrics(ctx.organizationId),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-foreground">
            Pacientes
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Fichas cadastrais, anamnese inicial criptografada e aceite do Termo LGPD.
          </p>
        </div>

        <Link href="/pacientes/novo">
          <Button>
            <Plus className="h-4 w-4" />
            Novo paciente
          </Button>
        </Link>
      </div>

      {/* Metrics Strip */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="pt-5 pb-4">
            <p className="text-xs font-medium text-muted-foreground">Ativos</p>
            <p className="mt-1 font-serif text-2xl font-semibold text-foreground">
              {metrics.active}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="pt-5 pb-4">
            <p className="text-xs font-medium text-muted-foreground">Anamnese preenchida</p>
            <p className="mt-1 font-serif text-2xl font-semibold text-foreground">
              {metrics.withAnamnesis}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="pt-5 pb-4">
            <p className="text-xs font-medium text-muted-foreground">Termo LGPD aceito</p>
            <p className="mt-1 font-serif text-2xl font-semibold text-foreground">
              {metrics.withLgpdConsent}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="pt-5 pb-4">
            <p className="text-xs font-medium text-muted-foreground">Total (incl. arquivados)</p>
            <p className="mt-1 font-serif text-2xl font-semibold text-foreground">
              {metrics.total}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Search & Status Filters */}
      <Card>
        <CardBody className="pt-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <form method="GET" action="/pacientes" className="relative flex-1 max-w-md">
              <input type="hidden" name="status" value={statusFilter} />
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                name="q"
                defaultValue={search}
                placeholder="Buscar por nome completo ou nome social..."
                className="flex h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
              />
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                const href = `/pacientes?status=${tab.key}${search ? `&q=${encodeURIComponent(search)}` : ""}`;
                return (
                  <Link
                    key={tab.key}
                    href={href}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-surface-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {patientsList.length === 0 ? (
            <div className="py-12 text-center space-y-3 border-t border-border/70">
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
            <div className="divide-y divide-border border-t border-border/70">
              {patientsList.map((patient) => {
                const st = STATUS_BADGE[patient.status];
                return (
                  <Link
                    key={patient.id}
                    href={`/pacientes/${patient.id}`}
                    className="py-3.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-4 hover:bg-surface-muted/60 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-foreground truncate">
                          {patient.socialName
                            ? `${patient.socialName} (${patient.fullName})`
                            : patient.fullName}
                        </p>
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {patient.lgpdConsentAt ? (
                          <Badge tone="sage">
                            <ShieldCheck className="h-3 w-3" />
                            LGPD
                          </Badge>
                        ) : null}
                        {patient.hasAnamnesis ? (
                          <Badge tone="neutral">
                            <ClipboardCheck className="h-3 w-3" />
                            Anamnese
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {patient.defaultModality === "ONLINE" ? "Online" : "Presencial"} ·{" "}
                        {patient.billingMode === "PER_SESSION"
                          ? "Por sessão"
                          : "Pacote / Mensalidade"}
                        {patient.defaultSessionPriceCents !== null
                          ? ` · ${formatCentsToBrl(patient.defaultSessionPriceCents)}`
                          : ""}
                        {patient.phoneWhatsapp ? ` · ${patient.phoneWhatsapp}` : ""}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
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

"use client";

import * as Tabs from "@radix-ui/react-tabs";
import {
  FileJson2,
  History,
  Settings2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BackupPanel } from "@/components/backup-panel";
import { ContractTemplateEditor } from "@/components/contracts/contract-template-editor";
import { SecurityPanel } from "@/components/security-panel";
import { ClinicalTemplatesPanel } from "@/components/templates/clinical-templates-panel";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
} from "@/components/ui/primitives";
import {
  WorkspaceForm,
  type WorkspaceFormDefaults,
} from "@/components/workspace-form";
import type {
  AnamnesisTemplateDoc,
  EvolutionTemplateDoc,
} from "@/lib/firebase/types";
import type { OnboardingInput } from "@/lib/validators";

export interface AuditLogItem {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string;
  createdAt: string;
}

const ACTION_LABELS: Record<string, string> = {
  WORKSPACE_PROVISIONED: "Consultório provisionado",
  ONBOARDING_COMPLETED: "Onboarding profissional concluído",
  SETTINGS_UPDATED: "Configurações atualizadas",
  ANAMNESIS_TEMPLATES_UPDATED: "Modelos de Anamnese atualizados",
  EVOLUTION_TEMPLATES_UPDATED: "Modelos de Evolução atualizados",
  PASSWORD_CHANGED: "Senha alterada",
  EMAIL_VERIFICATION_SENT: "E-mail de confirmação reenviado",
  PATIENT_CREATED: "Paciente cadastrado",
  PATIENT_UPDATED: "Ficha do paciente atualizada",
  PATIENT_ARCHIVED: "Paciente arquivado (CFP)",
  PATIENT_RESTORED: "Status do paciente atualizado",
  ANAMNESIS_VIEWED: "Anamnese visualizada",
  ANAMNESIS_UPDATED: "Anamnese atualizada pelo psicólogo",
  INTAKE_TOKEN_CREATED: "Link público de anamnese gerado",
  INTAKE_SUBMITTED: "Anamnese pública importada com aceite LGPD",
  SESSION_CREATED: "Sessão agendada",
  RECURRENCE_CREATED: "Série recorrente criada",
  SESSION_UPDATED: "Sessão atualizada",
  SESSION_STATUS_CHANGED: "Status clínico da sessão alterado",
  SESSION_RESCHEDULED: "Sessão remarcada",
  SESSION_CANCELED: "Sessão cancelada",
  SCHEDULE_BLOCK_CREATED: "Bloqueio de horário criado na Agenda",
  SCHEDULE_BLOCK_DELETED: "Bloqueio de horário removido da Agenda",
  CLINICAL_RECORD_VIEWED: "Prontuário Psicológico visualizado",
  EVOLUTION_CREATED: "Rascunho de evolução criado",
  EVOLUTION_UPDATED: "Rascunho de evolução salvo",
  EVOLUTION_FINALIZED: "Evolução finalizada e travada (CFP / SHA-256)",
  EVOLUTION_ADDENDUM_ADDED: "Adendo cronológico adicionado",
  PRONTUARIO_EXPORTED: "Prontuário Psicológico exportado (PDF)",
  PRIVATE_NOTE_VIEWED: "Anotações Privadas visualizadas",
  PRIVATE_NOTE_CREATED: "Anotação Privada criada",
  PRIVATE_NOTE_UPDATED: "Anotação Privada atualizada",
  PRIVATE_NOTE_ARCHIVED: "Anotação Privada arquivada/restaurada",
  PACKAGE_CREATED: "Pacote/mensalidade criado",
  PACKAGE_UPDATED: "Status de pacote atualizado",
  FINANCIAL_ENTRY_CREATED: "Lançamento financeiro criado",
  FINANCIAL_ENTRY_PAID: "Pagamento registrado",
  FINANCIAL_ENTRY_STATUS_CHANGED: "Status financeiro atualizado",
  RECEITA_SAUDE_MARKED: "Marcação Receita Saúde atualizada",
  RECEITA_SAUDE_EXPORTED: "Relatório Receita Saúde exportado (CSV)",
  RECEIPT_GENERATED: "Recibo simples gerado (PDF)",
  ATTENDANCE_DECLARATION_GENERATED:
    "Declaração de Comparecimento gerada (PDF · CFP)",
  EXPENSE_CREATED: "Despesa registrada no Livro-Caixa",
  EXPENSE_UPDATED: "Despesa atualizada no Livro-Caixa",
  EXPENSE_ARCHIVED: "Despesa arquivada/restaurada no Livro-Caixa",
  EXPENSE_FIXED_REPEATED: "Despesas fixas repetidas do mês anterior",
  ANNUAL_REPORT_EXPORTED: "Relatório Anual (IRPF) exportado",
  CFP_DOCUMENT_CREATED: "Rascunho de documento CFP criado (Res. 06/2019)",
  CFP_DOCUMENT_UPDATED: "Rascunho de documento CFP atualizado",
  CFP_DOCUMENT_FINALIZED: "Documento CFP finalizado e travado (SHA-256)",
  CFP_DOCUMENT_EXPORTED: "Documento CFP exportado em PDF (M + Ψ)",
  CONTRACT_TEMPLATE_UPDATED: "Modelo de Contrato Terapêutico atualizado",
  CONTRACT_CREATED: "Contrato Terapêutico gerado para assinatura",
  CONTRACT_SIGNED: "Contrato Terapêutico assinado pelo paciente (SHA-256)",
  CONTRACT_REVOKED: "Link pendente de Contrato Terapêutico revogado",
  CONTRACT_EXPORTED: "Contrato Terapêutico exportado em PDF (M + Ψ)",
  ASSESSMENT_CREATED: "Escala clínica aplicada em sessão",
  ASSESSMENT_LINK_CREATED: "Link público de escala clínica gerado",
  ASSESSMENT_SUBMITTED: "Escala clínica respondida pelo paciente",
  WORKSPACE_BACKUP_EXPORTED: "Backup completo do consultório exportado (JSON)",
};

const RESOURCE_META: Record<
  string,
  { label: string; dotClass: string; tone: "sage" | "success" | "warning" | "neutral" }
> = {
  clinical_evolution: {
    label: "Prontuário",
    dotClass: "bg-primary",
    tone: "sage",
  },
  private_note: {
    label: "Anotação Privada",
    dotClass: "bg-terracotta",
    tone: "warning",
  },
  financial_entry: {
    label: "Financeiro",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    tone: "success",
  },
  billing_package: {
    label: "Pacote",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    tone: "success",
  },
  clinic_expense: {
    label: "Livro-Caixa",
    dotClass: "bg-terracotta",
    tone: "warning",
  },
  cfp_document: {
    label: "Documento CFP",
    dotClass: "bg-primary",
    tone: "sage",
  },
  therapeutic_contract: {
    label: "Contrato",
    dotClass: "bg-primary",
    tone: "success",
  },
  clinical_assessment: {
    label: "Escala Clínica",
    dotClass: "bg-primary",
    tone: "sage",
  },
  patient: {
    label: "Paciente",
    dotClass: "bg-primary/80",
    tone: "sage",
  },
  patient_anamnesis: {
    label: "Anamnese",
    dotClass: "bg-primary/80",
    tone: "sage",
  },
  patient_intake_token: {
    label: "Link LGPD",
    dotClass: "bg-terracotta",
    tone: "warning",
  },
  session: {
    label: "Agenda",
    dotClass: "bg-primary",
    tone: "neutral",
  },
  schedule_block: {
    label: "Bloqueio",
    dotClass: "bg-muted-foreground",
    tone: "neutral",
  },
  user_security: {
    label: "Segurança",
    dotClass: "bg-amber-500",
    tone: "warning",
  },
  organization_settings: {
    label: "Consultório",
    dotClass: "bg-muted-foreground",
    tone: "neutral",
  },
  organization: {
    label: "Consultório",
    dotClass: "bg-muted-foreground",
    tone: "neutral",
  },
};

export function SettingsTabs({
  userId,
  organizationId,
  organizationSlug,
  emailVerified,
  defaults,
  anamnesisTemplates,
  evolutionTemplates,
  therapeuticContractTemplate,
  onSaveSettings,
  onTemplatesChanged,
  onReloadAuditLogs,
  auditEntries,
}: {
  userId: string;
  organizationId: string;
  organizationSlug: string;
  emailVerified: boolean;
  defaults: WorkspaceFormDefaults;
  anamnesisTemplates: AnamnesisTemplateDoc[];
  evolutionTemplates: EvolutionTemplateDoc[];
  therapeuticContractTemplate: string;
  onSaveSettings: (input: OnboardingInput) => Promise<void>;
  onTemplatesChanged: () => Promise<void>;
  onReloadAuditLogs: () => Promise<void>;
  auditEntries: AuditLogItem[];
}) {
  return (
    <Tabs.Root defaultValue="consultorio" className="space-y-6">
      <Tabs.List className="flex w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-border bg-surface p-1.5 shadow-2xs">
        <Tabs.Trigger
          value="consultorio"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
        >
          <Settings2 className="h-4 w-4 shrink-0" />
          <span>Perfil, Pix &amp; WhatsApp</span>
        </Tabs.Trigger>
        <Tabs.Trigger
          value="modelos"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>Modelos Clínicos</span>
          <Badge tone="sage">
            {anamnesisTemplates.length + evolutionTemplates.length}
          </Badge>
        </Tabs.Trigger>
        <Tabs.Trigger
          value="seguranca"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Segurança</span>
        </Tabs.Trigger>
        <Tabs.Trigger
          value="backup"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
        >
          <FileJson2 className="h-4 w-4 shrink-0" />
          <span>Backup &amp; LGPD</span>
        </Tabs.Trigger>
        <Tabs.Trigger
          value="auditoria"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:ring-1 data-[state=active]:ring-primary/20 data-[state=active]:shadow-2xs cursor-pointer"
        >
          <History className="h-4 w-4 shrink-0" />
          <span>Trilha de Auditoria</span>
          <Badge tone="neutral">{auditEntries.length}</Badge>
        </Tabs.Trigger>
      </Tabs.List>

      <Tabs.Content value="consultorio">
        <WorkspaceForm
          defaults={defaults}
          onSave={onSaveSettings}
          submitLabel="Salvar alterações"
          mode="settings"
        />
      </Tabs.Content>

      <Tabs.Content value="modelos">
        <div className="space-y-6">
          <ClinicalTemplatesPanel
            userId={userId}
            organizationId={organizationId}
            anamnesisTemplates={anamnesisTemplates}
            evolutionTemplates={evolutionTemplates}
            onTemplatesChanged={onTemplatesChanged}
          />
          <ContractTemplateEditor
            userId={userId}
            organizationId={organizationId}
            initialTemplate={therapeuticContractTemplate}
            onSaved={onTemplatesChanged}
          />
        </div>
      </Tabs.Content>

      <Tabs.Content value="seguranca">
        <SecurityPanel />
      </Tabs.Content>

      <Tabs.Content value="backup">
        <BackupPanel
          userId={userId}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
          emailVerified={emailVerified}
          hasCrp={Boolean(defaults.crpNumber.trim())}
          hasPixKey={Boolean(defaults.pixKey.trim())}
          onBackupCompleted={onReloadAuditLogs}
        />
      </Tabs.Content>

      <Tabs.Content value="auditoria">
        <Card className="overflow-hidden">
          <CardHeader className="bg-editorial-atmosphere border-b border-border/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                  Append-Only · Firestore Security Rules
                </p>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground mt-0.5">
                  Trilha de Auditoria do Consultório
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Registro cronológico imutável de acessos e operações críticas,
                  sem expor conteúdo clínico ou CPFs.
                </p>
              </div>
              <Badge tone="sage">
                <span className="font-mono">{auditEntries.length}</span>{" "}
                {auditEntries.length === 1
                  ? "evento recente"
                  : "eventos recentes"}
              </Badge>
            </div>
          </CardHeader>

          <CardBody className="pt-6">
            {auditEntries.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                  <History className="h-5 w-5" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Nenhum evento registrado ainda.
                </p>
              </div>
            ) : (
              <ol className="relative space-y-3 pl-6 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                {auditEntries.map((item) => {
                  const resMeta = RESOURCE_META[item.resourceType] ?? {
                    label: item.resourceType,
                    dotClass: "bg-muted-foreground",
                    tone: "neutral" as const,
                  };

                  return (
                    <li
                      key={item.id}
                      className="relative rounded-2xl border border-border/80 bg-surface-muted/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 hover:bg-surface-muted/50 transition-colors"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute -left-6 top-4 h-3.5 w-3.5 rounded-full border-2 border-surface ${resMeta.dotClass}`}
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-medium text-foreground">
                          {ACTION_LABELS[item.action] ?? item.action}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge tone={resMeta.tone}>{resMeta.label}</Badge>
                          <span className="font-mono text-[11px] opacity-75">
                            {item.resourceId.slice(0, 8)}
                          </span>
                        </div>
                      </div>
                      <time className="font-mono text-xs text-muted-foreground tabular-nums shrink-0">
                        {new Date(item.createdAt).toLocaleString("pt-BR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </time>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardBody>
        </Card>
      </Tabs.Content>
    </Tabs.Root>
  );
}

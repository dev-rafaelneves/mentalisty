"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { FileJson2, History, Settings2, ShieldCheck } from "lucide-react";
import { BackupPanel } from "@/components/backup-panel";
import { SecurityPanel } from "@/components/security-panel";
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
  ATTENDANCE_DECLARATION_GENERATED: "Declaração de Comparecimento gerada (PDF · CFP)",
  WORKSPACE_BACKUP_EXPORTED: "Backup completo do consultório exportado (JSON)",
};

export function SettingsTabs({
  userId,
  organizationId,
  organizationSlug,
  emailVerified,
  defaults,
  onSaveSettings,
  onReloadAuditLogs,
  auditEntries,
}: {
  userId: string;
  organizationId: string;
  organizationSlug: string;
  emailVerified: boolean;
  defaults: WorkspaceFormDefaults;
  onSaveSettings: (input: OnboardingInput) => Promise<void>;
  onReloadAuditLogs: () => Promise<void>;
  auditEntries: AuditLogItem[];
}) {
  return (
    <Tabs.Root defaultValue="consultorio" className="space-y-6">
      <Tabs.List className="inline-flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1">
        <Tabs.Trigger
          value="consultorio"
          className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
        >
          <Settings2 className="h-4 w-4" />
          Perfil, Pix &amp; WhatsApp
        </Tabs.Trigger>
        <Tabs.Trigger
          value="seguranca"
          className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          Segurança
        </Tabs.Trigger>
        <Tabs.Trigger
          value="backup"
          className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
        >
          <FileJson2 className="h-4 w-4" />
          Backup &amp; LGPD
        </Tabs.Trigger>
        <Tabs.Trigger
          value="auditoria"
          className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground cursor-pointer"
        >
          <History className="h-4 w-4" />
          Trilha de Auditoria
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
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-xl font-semibold text-foreground">
                  Trilha de Auditoria do Consultório
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Registro imutável (append-only protegido por Firestore Rules) sem expor
                  conteúdo clínico ou CPFs.
                </p>
              </div>
              <Badge tone="sage">{auditEntries.length} eventos recentes</Badge>
            </div>
          </CardHeader>
          <CardBody>
            {auditEntries.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum evento registrado ainda.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {auditEntries.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-sm"
                  >
                    <div>
                      <p className="font-medium text-foreground">
                        {ACTION_LABELS[item.action] ?? item.action}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Recurso: {item.resourceType}
                      </p>
                    </div>
                    <time className="text-xs text-muted-foreground tabular-nums">
                      {new Date(item.createdAt).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </time>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </Tabs.Content>
    </Tabs.Root>
  );
}

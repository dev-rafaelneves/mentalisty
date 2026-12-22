"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { History, Settings2, ShieldCheck } from "lucide-react";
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
import { TwoFactorPanel } from "@/components/two-factor-panel";
import { updateWorkspaceSettingsAction } from "@/modules/organizations/actions";

export interface AuditLogItem {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string;
  ipAddress: string | null;
  createdAt: string;
}

const ACTION_LABELS: Record<string, string> = {
  WORKSPACE_PROVISIONED: "Consultório provisionado",
  ONBOARDING_COMPLETED: "Onboarding profissional concluído",
  SETTINGS_UPDATED: "Configurações atualizadas",
  TWO_FACTOR_ENABLED: "2FA ativado",
  TWO_FACTOR_DISABLED: "2FA desativado",
  PATIENT_CREATED: "Paciente cadastrado",
  PATIENT_UPDATED: "Ficha do paciente atualizada",
  PATIENT_ARCHIVED: "Paciente arquivado (CFP)",
  PATIENT_RESTORED: "Status do paciente atualizado",
  ANAMNESIS_VIEWED: "Anamnese visualizada",
  ANAMNESIS_UPDATED: "Anamnese atualizada pelo psicólogo",
  INTAKE_TOKEN_CREATED: "Link público de anamnese gerado",
  INTAKE_SUBMITTED: "Anamnese pública enviada com aceite LGPD",
  SESSION_CREATED: "Sessão agendada",
  RECURRENCE_CREATED: "Série recorrente criada",
  SESSION_UPDATED: "Sessão atualizada",
  SESSION_STATUS_CHANGED: "Status clínico da sessão alterado",
  SESSION_RESCHEDULED: "Sessão remarcada",
  SESSION_CANCELED: "Sessão cancelada",
};

export function SettingsTabs({
  defaults,
  twoFactorEnabled,
  auditEntries,
}: {
  defaults: WorkspaceFormDefaults;
  twoFactorEnabled: boolean;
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
          Segurança &amp; 2FA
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
          action={updateWorkspaceSettingsAction}
          submitLabel="Salvar alterações"
          mode="settings"
        />
      </Tabs.Content>

      <Tabs.Content value="seguranca" className="space-y-6">
        <TwoFactorPanel initialEnabled={twoFactorEnabled} />
        <Card>
          <CardHeader>
            <h3 className="font-serif text-lg font-semibold text-foreground">
              Proteção de Dados Clínicos (LGPD &amp; CFP)
            </h3>
          </CardHeader>
          <CardBody className="grid gap-3 sm:grid-cols-3 text-sm">
            <div className="rounded-xl bg-surface-muted/60 p-3.5">
              <p className="font-semibold text-foreground">AES-256-GCM</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Criptografia autenticada no servidor com AAD vinculado ao seu consultório.
              </p>
            </div>
            <div className="rounded-xl bg-surface-muted/60 p-3.5">
              <p className="font-semibold text-foreground">Isolamento Multi-Tenant</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Todas as consultas exigem verificação de vínculo com sua organização ativa.
              </p>
            </div>
            <div className="rounded-xl bg-surface-muted/60 p-3.5">
              <p className="font-semibold text-foreground">Guarda Mínima CFP</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Arquitetura preparada para guarda de 5 anos e separação Prontuário vs. Registro Documental.
              </p>
            </div>
          </CardBody>
        </Card>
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
                  Registro append-only de eventos relevantes de segurança e configurações (sem
                  expor texto clínico).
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
                        {item.ipAddress ? ` · IP ${item.ipAddress}` : ""}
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

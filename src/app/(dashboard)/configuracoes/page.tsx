"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import {
  type AuditLogItem,
  SettingsTabs,
} from "@/components/settings-tabs";
import { listRecentAuditLogs } from "@/lib/audit";
import { saveOnboardingAndSettings } from "@/modules/organizations/service";

export default function SettingsPage() {
  const { workspace, refreshWorkspace } = useAuth();
  const [auditEntries, setAuditEntries] = useState<AuditLogItem[]>([]);

  const loadLogs = useCallback(async () => {
    if (!workspace) return;
    const logs = await listRecentAuditLogs(workspace.organization.id, 30);
    setAuditEntries(
      logs.map((entry) => ({
        id: entry.id,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        createdAt: entry.createdAt.toISOString(),
      })),
    );
  }, [workspace]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  if (!workspace) return null;

  const priceFormatted = (workspace.settings.defaultSessionPriceCents / 100)
    .toFixed(2)
    .replace(".", ",");

  return (
    <div className="space-y-6">
      {/* Editorial Settings Header */}
      <section className="rounded-3xl border border-border bg-surface bg-editorial-atmosphere p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
              Preferências &amp; Conformidade
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
              Configurações
            </h1>
            <p className="text-sm text-muted-foreground">
              Dados do consultório, Pix, templates de WhatsApp, segurança,
              portabilidade LGPD e trilha de auditoria.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs text-muted-foreground">
            {workspace.profile?.crpNumber ? (
              <span className="font-mono font-medium text-foreground">
                CRP {workspace.profile.crpNumber}
              </span>
            ) : null}
            {workspace.profile?.crpNumber ? <span aria-hidden="true">·</span> : null}
            <span>Plano {workspace.subscription.planName}</span>
          </div>
        </div>
      </section>

      <SettingsTabs
        userId={workspace.user.id}
        organizationId={workspace.organization.id}
        organizationSlug={workspace.organization.slug ?? "consultorio"}
        emailVerified={workspace.user.emailVerified}
        anamnesisTemplates={workspace.settings.anamnesisTemplates}
        evolutionTemplates={workspace.settings.evolutionTemplates}
        therapeuticContractTemplate={
          workspace.settings.therapeuticContractTemplate
        }
        auditEntries={auditEntries}
        onReloadAuditLogs={loadLogs}
        onTemplatesChanged={async () => {
          await refreshWorkspace();
          await loadLogs();
        }}
        onSaveSettings={async (input) => {
          await saveOnboardingAndSettings(
            {
              userId: workspace.user.id,
              organizationId: workspace.organization.id,
            },
            input,
            { markOnboardingCompleted: true },
          );
          await refreshWorkspace();
          await loadLogs();
        }}
        defaults={{
          organizationName: workspace.organization.name,
          crpNumber: workspace.profile?.crpNumber ?? "",
          taxRegime: workspace.profile?.taxRegime ?? "PF",
          cpfMasked: workspace.profile?.cpfMasked ?? null,
          cnpj: workspace.profile?.cnpj ?? "",
          phoneWhatsapp: workspace.profile?.phoneWhatsapp ?? "",
          specialtyApproach: workspace.profile?.specialtyApproach ?? "",
          defaultSessionDurationMin:
            workspace.settings.defaultSessionDurationMin,
          defaultSessionPriceBrl: priceFormatted,
          defaultTelehealthUrl: workspace.settings.defaultTelehealthUrl ?? "",
          cancellationPolicyNote:
            workspace.settings.cancellationPolicyNote ?? "",
          pixKey: workspace.settings.pixKey ?? "",
          pixRecipientName: workspace.settings.pixRecipientName ?? "",
          whatsappReminderTemplate: workspace.settings.whatsappReminderTemplate,
          whatsappBillingTemplate: workspace.settings.whatsappBillingTemplate,
        }}
      />
    </div>
  );
}

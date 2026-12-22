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
      <div>
        <h1 className="font-serif text-3xl font-semibold text-foreground">
          Configurações
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Gerencie os dados do seu consultório, templates de WhatsApp, segurança e trilha de auditoria.
        </p>
      </div>

      <SettingsTabs
        userId={workspace.user.id}
        organizationId={workspace.organization.id}
        organizationSlug={workspace.organization.slug ?? "consultorio"}
        emailVerified={workspace.user.emailVerified}
        auditEntries={auditEntries}
        onReloadAuditLogs={loadLogs}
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

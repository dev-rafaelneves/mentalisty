import { listRecentAuditLogs } from "@/lib/audit";
import { requireSessionContext } from "@/lib/session";
import { SettingsTabs } from "@/components/settings-tabs";
import { getWorkspaceProfileData } from "@/modules/organizations/service";

export default async function SettingsPage() {
  const ctx = await requireSessionContext({ redirectOnUnauth: true });
  const [data, logs] = await Promise.all([
    getWorkspaceProfileData({
      userId: ctx.userId,
      organizationId: ctx.organizationId,
    }),
    listRecentAuditLogs(ctx.organizationId, 30),
  ]);

  const priceFormatted = (data.settings.defaultSessionPriceCents / 100)
    .toFixed(2)
    .replace(".", ",");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-foreground">
          Configurações
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Gerencie os dados do seu consultório, templates de WhatsApp, 2FA e trilha de auditoria.
        </p>
      </div>

      <SettingsTabs
        twoFactorEnabled={data.user.twoFactorEnabled}
        auditEntries={logs.map((entry) => ({
          id: entry.id,
          action: entry.action,
          resourceType: entry.resourceType,
          resourceId: entry.resourceId,
          ipAddress: entry.ipAddress,
          createdAt: entry.createdAt.toISOString(),
        }))}
        defaults={{
          organizationName: data.organization.name,
          crpNumber: data.profile?.crpNumber ?? "",
          cpfMasked: data.profile?.cpfMasked ?? null,
          cnpj: data.profile?.cnpj ?? "",
          phoneWhatsapp: data.profile?.phoneWhatsapp ?? "",
          specialtyApproach: data.profile?.specialtyApproach ?? "",
          defaultSessionDurationMin: data.settings.defaultSessionDurationMin,
          defaultSessionPriceBrl: priceFormatted,
          defaultTelehealthUrl: data.settings.defaultTelehealthUrl ?? "",
          cancellationPolicyNote: data.settings.cancellationPolicyNote ?? "",
          pixKey: data.settings.pixKey ?? "",
          pixRecipientName: data.settings.pixRecipientName ?? "",
          whatsappReminderTemplate: data.settings.whatsappReminderTemplate,
          whatsappBillingTemplate: data.settings.whatsappBillingTemplate,
        }}
      />
    </div>
  );
}

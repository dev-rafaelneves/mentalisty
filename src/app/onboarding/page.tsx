import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { Badge } from "@/components/ui/primitives";
import { WorkspaceForm } from "@/components/workspace-form";
import { requireSessionContext } from "@/lib/session";
import { completeOnboardingAction } from "@/modules/organizations/actions";
import { getWorkspaceProfileData } from "@/modules/organizations/service";

export default async function OnboardingPage() {
  const ctx = await requireSessionContext({ redirectOnUnauth: true });
  const data = await getWorkspaceProfileData({
    userId: ctx.userId,
    organizationId: ctx.organizationId,
  });

  if (data.settings.onboardingCompletedAt) {
    redirect("/painel");
  }

  const priceFormatted = (data.settings.defaultSessionPriceCents / 100)
    .toFixed(2)
    .replace(".", ",");

  return (
    <div className="min-h-dvh bg-background py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
          <BrandLogo href="/onboarding" />
          <Badge tone="sage">Configuração inicial · ~2 minutos</Badge>
        </header>

        <div>
          <h1 className="font-serif text-3xl font-semibold text-foreground">
            Bem-vindo(a), {data.user.name.split(" ")[0]}!
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
            Configure os dados essenciais do seu consultório para começar a usar o
            Mentalisty com conformidade CFP e cobranças rápidas no WhatsApp.
          </p>
        </div>

        <WorkspaceForm
          mode="onboarding"
          action={completeOnboardingAction}
          submitLabel="Concluir e acessar meu painel"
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
            pixRecipientName: data.settings.pixRecipientName ?? data.user.name,
            whatsappReminderTemplate: data.settings.whatsappReminderTemplate,
            whatsappBillingTemplate: data.settings.whatsappBillingTemplate,
          }}
        />
      </div>
    </div>
  );
}

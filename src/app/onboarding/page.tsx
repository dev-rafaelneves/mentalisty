"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { BrandLogo } from "@/components/brand-logo";
import { Badge } from "@/components/ui/primitives";
import { WorkspaceForm } from "@/components/workspace-form";
import { saveOnboardingAndSettings } from "@/modules/organizations/service";

export default function OnboardingPage() {
  const router = useRouter();
  const { firebaseUser, workspace, loading, refreshWorkspace } = useAuth();

  useEffect(() => {
    if (!loading && !firebaseUser) {
      router.replace("/entrar");
    } else if (!loading && workspace?.settings.onboardingCompletedAt) {
      router.replace("/painel");
    }
  }, [loading, firebaseUser, workspace, router]);

  if (loading || !workspace) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-background">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Preparando seu consultório...
        </div>
      </div>
    );
  }

  const priceFormatted = (workspace.settings.defaultSessionPriceCents / 100)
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
            Bem-vindo(a), {workspace.user.name.split(" ")[0]}!
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
            Configure os dados essenciais do seu consultório para começar a usar o
            Mentalisty com conformidade CFP e cobranças rápidas no WhatsApp.
          </p>
        </div>

        <WorkspaceForm
          mode="onboarding"
          submitLabel="Concluir e acessar meu painel"
          onSave={async (input) => {
            await saveOnboardingAndSettings(
              {
                userId: workspace.user.id,
                organizationId: workspace.organization.id,
              },
              input,
              { markOnboardingCompleted: true },
            );
            await refreshWorkspace();
            router.push("/painel");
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
            pixRecipientName:
              workspace.settings.pixRecipientName ?? workspace.user.name,
            whatsappReminderTemplate:
              workspace.settings.whatsappReminderTemplate,
            whatsappBillingTemplate: workspace.settings.whatsappBillingTemplate,
          }}
        />
      </div>
    </div>
  );
}

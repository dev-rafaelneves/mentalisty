"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge, SkipToContentLink } from "@/components/ui/primitives";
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
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="min-h-dvh flex items-center justify-center bg-background"
      >
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Preparando seu consultório...
        </div>
      </div>
    );
  }

  const priceFormatted = (workspace.settings.defaultSessionPriceCents / 100)
    .toFixed(2)
    .replace(".", ",");

  const firstName = workspace.user.name.split(" ")[0];

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SkipToContentLink />
      {/* Editorial Sticky Header */}
      <header className="sticky top-0 z-20 border-b border-border/80 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <BrandLogo href="/onboarding" />
          <div className="flex items-center gap-2.5">
            <Badge tone="terracotta" className="hidden sm:inline-flex">
              <Sparkles className="h-3 w-3" />
              Configuração inicial · ~2 min
            </Badge>
            <ThemeToggle variant="icon" />
          </div>
        </div>
      </header>

      {/* Editorial Welcome Band */}
      <div className="border-b border-border/70 bg-editorial-atmosphere">
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            Mentalisty · Primeiro Acesso
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
            Boas-vindas, <span className="italic text-primary">{firstName}</span>.
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-muted-foreground leading-relaxed">
            Em três passos rápidos, deixamos seu consultório configurado com
            identificação CFP, padrões de agenda, chave Pix e mensagens prontas
            para o WhatsApp.
          </p>
        </div>
      </div>

      {/* Onboarding Form Body */}
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10 focus:outline-none"
      >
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
      </main>
    </div>
  );
}

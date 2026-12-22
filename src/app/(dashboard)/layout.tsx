"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DashboardShell } from "@/components/dashboard-shell";
import { AlertBanner } from "@/components/ui/primitives";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { firebaseUser, workspace, loading, error } = useAuth();

  useEffect(() => {
    if (!loading && !firebaseUser) {
      router.replace("/entrar");
    } else if (
      !loading &&
      firebaseUser &&
      workspace &&
      !workspace.settings.onboardingCompletedAt
    ) {
      router.replace("/onboarding");
    }
  }, [loading, firebaseUser, workspace, router]);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-background">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Carregando consultório...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-background">
        <div className="max-w-md w-full">
          <AlertBanner tone="danger" title="Erro ao conectar ao consultório">
            {error}
          </AlertBanner>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !workspace || !workspace.settings.onboardingCompletedAt) {
    return null;
  }

  const emailHandle = workspace.user.email.split("@")[0]?.toLowerCase() ?? "";
  const rawUserName = workspace.user.name.trim();
  const resolvedDisplayName =
    rawUserName && rawUserName.toLowerCase() !== emailHandle
      ? rawUserName
      : workspace.settings.pixRecipientName?.trim() ||
        workspace.organization.name.replace(/^Consultório\s+/i, "").trim() ||
        rawUserName;

  return (
    <DashboardShell
      workspaceName={workspace.organization.name}
      userName={resolvedDisplayName}
      crpNumber={workspace.profile?.crpNumber}
      emailVerified={workspace.user.emailVerified}
    >
      {children}
    </DashboardShell>
  );
}

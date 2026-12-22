import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { requireSessionContext } from "@/lib/session";
import { getWorkspaceProfileData } from "@/modules/organizations/service";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireSessionContext({ redirectOnUnauth: true });
  const workspace = await getWorkspaceProfileData({
    userId: ctx.userId,
    organizationId: ctx.organizationId,
  });

  if (!workspace.settings.onboardingCompletedAt) {
    redirect("/onboarding");
  }

  return (
    <DashboardShell
      workspaceName={workspace.organization.name}
      userName={workspace.user.name}
      crpNumber={workspace.profile?.crpNumber}
      twoFactorEnabled={workspace.user.twoFactorEnabled}
    >
      {children}
    </DashboardShell>
  );
}

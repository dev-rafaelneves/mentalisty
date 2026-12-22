"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { signOut as firebaseSignOut } from "firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/brand-logo";
import { Badge, Button } from "@/components/ui/primitives";

const NAV_ITEMS = [
  { href: "/painel", label: "Visão Geral", mobileLabel: "Início", icon: LayoutDashboard },
  { href: "/agenda", label: "Agenda", mobileLabel: "Agenda", icon: CalendarDays },
  { href: "/pacientes", label: "Pacientes", mobileLabel: "Pacientes", icon: Users },
  { href: "/financeiro", label: "Financeiro", mobileLabel: "Financeiro", icon: Wallet },
  { href: "/configuracoes", label: "Configurações", mobileLabel: "Ajustes", icon: Settings },
] as const;

export function DashboardShell({
  children,
  workspaceName,
  userName,
  crpNumber,
  twoFactorEnabled,
}: {
  children: React.ReactNode;
  workspaceName: string;
  userName: string;
  crpNumber?: string | null;
  twoFactorEnabled: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    try {
      await firebaseSignOut(getFirebaseClientAuth());
    } catch {
      // Ignore client sign-out error in offline local mode
    }
    router.push("/entrar");
    router.refresh();
  }

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-surface">
        <div className="p-5 border-b border-border/80">
          <BrandLogo href="/painel" />
          <div className="mt-4 rounded-xl bg-surface-muted/70 px-3 py-2.5">
            <p className="text-xs font-semibold text-foreground truncate">
              {workspaceName}
            </p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground truncate">
                {crpNumber ? `CRP ${crpNumber}` : userName}
              </span>
              {twoFactorEnabled ? (
                <Badge tone="success" className="px-1.5 py-0 text-[10px]">
                  <ShieldCheck className="h-3 w-3" />
                  2FA
                </Badge>
              ) : null}
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-border/80">
          <div className="mb-3 px-1">
            <p className="text-xs font-medium text-foreground truncate">{userName}</p>
            <p className="text-[11px] text-muted-foreground">Plano Beta Fechado</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
            Sair da conta
          </Button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-surface/95 backdrop-blur-sm px-4">
        <BrandLogo href="/painel" />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleSignOut}
          aria-label="Sair"
        >
          <LogOut className="h-4 w-4" />
          Sair
        </Button>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-68 pb-20 lg:pb-10">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegação móvel"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-surface/95 backdrop-blur-sm"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

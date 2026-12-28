"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Settings,
  Users,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { BrandLogo } from "@/components/brand-logo";
import { PwaInstallBanner } from "@/components/pwa-install-banner";
import { SessionSecurityGuard } from "@/components/session-security-guard";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge, Button, SkipToContentLink } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/painel", label: "Visão Geral", mobileLabel: "Início", icon: LayoutDashboard },
  { href: "/agenda", label: "Agenda", mobileLabel: "Agenda", icon: CalendarDays },
  { href: "/pacientes", label: "Pacientes", mobileLabel: "Pacientes", icon: Users },
  { href: "/financeiro", label: "Financeiro", mobileLabel: "Financeiro", icon: Wallet },
  { href: "/configuracoes", label: "Configurações", mobileLabel: "Ajustes", icon: Settings },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "M";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DashboardShell({
  children,
  workspaceName,
  userName,
  crpNumber,
  emailVerified,
}: {
  children: React.ReactNode;
  workspaceName: string;
  userName: string;
  crpNumber?: string | null;
  emailVerified: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut } = useAuth();
  const initials = getInitials(userName);

  async function handleSignOut() {
    await signOut();
    router.push("/entrar");
  }

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-background text-foreground">
      <SkipToContentLink />
      {/* Desktop Editorial Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-surface">
        <div className="p-5 pb-4 border-b border-border/80">
          <BrandLogo href="/painel" />

          <div className="mt-5 rounded-2xl border border-border/80 bg-surface-muted/55 p-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground font-serif text-sm font-semibold ring-1 ring-primary/15">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-foreground truncate">
                  {workspaceName}
                </p>
                <div className="mt-0.5 flex items-center justify-between gap-1.5">
                  <span className="font-mono text-[11px] text-muted-foreground truncate">
                    {crpNumber ? `CRP ${crpNumber}` : userName}
                  </span>
                  {emailVerified ? (
                    <Badge tone="success" className="px-1.5 py-0 text-[10px]">
                      <MailCheck className="h-2.5 w-2.5" />
                      OK
                    </Badge>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>

        <nav
          className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
          aria-label="Navegação principal"
        >
          <p className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Consultório
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-accent text-accent-foreground shadow-xs ring-1 ring-primary/15"
                    : "text-muted-foreground hover:bg-surface-muted/80 hover:text-foreground",
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-terracotta"
                  />
                ) : null}
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-border/80 space-y-3 bg-surface-muted/25">
          <ThemeToggle variant="pill" className="w-full" />

          <div className="px-1 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground truncate">
                {userName}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Mentalisty · Psicologia Clínica
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              title="Sair da conta"
              aria-label="Sair da conta"
              className="shrink-0"
            >
              <LogOut className="h-4 w-4" />
              Sair
            </Button>
          </div>

          <div className="flex items-center justify-center gap-2 pt-1 border-t border-border/60 text-[11px] text-muted-foreground">
            <Link href="/privacidade" className="hover:text-foreground transition-colors">
              Privacidade
            </Link>
            <span>·</span>
            <Link href="/termos" className="hover:text-foreground transition-colors">
              Termos
            </Link>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-surface/92 backdrop-blur-md px-4">
        <BrandLogo href="/painel" />
        <div className="flex items-center gap-1.5">
          <ThemeToggle variant="icon" />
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
        </div>
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 lg:pl-72 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-12 focus:outline-none"
      >
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
          <SessionSecurityGuard emailVerified={emailVerified} />
          <PwaInstallBanner />
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (iOS safe-area aware) */}
      <nav
        aria-label="Navegação móvel"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-surface/94 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 px-1 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition-colors active:scale-95",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground",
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

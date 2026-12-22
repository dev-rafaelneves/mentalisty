"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { cn } from "@/lib/utils";

export function ThemeToggle({
  variant = "icon",
  className,
}: {
  variant?: "icon" | "pill";
  className?: string;
}) {
  const { theme, mounted, toggleTheme } = useTheme();
  const isDark = mounted && theme === "dark";

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={
          isDark
            ? "Alternar para modo claro editorial (Linen)"
            : "Alternar para modo escuro noturno (Floresta Profunda)"
        }
        className={cn(
          "inline-flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/60 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted cursor-pointer",
          className,
        )}
      >
        <span className="inline-flex items-center gap-2">
          {isDark ? (
            <Moon className="h-3.5 w-3.5 text-terracotta" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-terracotta" />
          )}
          <span>{isDark ? "Floresta Profunda" : "Editorial Claro"}</span>
        </span>
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {isDark ? "Escuro" : "Claro"}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Mudar para modo claro" : "Mudar para modo escuro noturno"}
      aria-label={
        isDark
          ? "Alternar para modo claro editorial"
          : "Alternar para modo escuro noturno"
      }
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground transition-all hover:border-border-strong hover:bg-surface-muted hover:text-foreground cursor-pointer",
        className,
      )}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-terracotta" />
      ) : (
        <Moon className="h-4 w-4 text-primary" />
      )}
    </button>
  );
}

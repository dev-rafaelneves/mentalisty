import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Mentalisty v1.0 Authorial Emblem: organic calligraphic "M" cradle fused with
 * a subtle central "Ψ" (Psi) stem and warm terracotta-gold point of clarity.
 */
export function BrandMarkSvg({
  className = "h-5 w-5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Organic M + Psi cradle */}
      <path
        d="M24 94V49C24 41.5 32.8 37.6 38.4 42.6C46.8 50.1 54.6 62.5 64 62.5C73.4 62.5 81.2 50.1 89.6 42.6C95.2 37.6 104 41.5 104 49V94"
        stroke="currentColor"
        strokeWidth="10.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Subtle central Psi vertical stem */}
      <path
        d="M64 40V96"
        stroke="currentColor"
        strokeWidth="9.5"
        strokeLinecap="round"
      />
      {/* Warm terracotta-gold clarity dot */}
      <circle cx="64" cy="24" r="7.5" fill="#DF9C6E" />
    </svg>
  );
}

export function BrandLogo({
  href = "/",
  compact = false,
  tone = "default",
  className,
}: {
  href?: string;
  compact?: boolean;
  tone?: "default" | "inverted";
  className?: string;
}) {
  const isInverted = tone === "inverted";

  const content = (
    <span className={cn("inline-flex items-center gap-2.5 group", className)}>
      <span
        className={cn(
          "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-[1.03]",
          isInverted
            ? "bg-white/12 text-[#f6f9f7] ring-1 ring-white/20"
            : "bg-gradient-to-br from-[#23584b] to-[#14352c] text-[#f6f9f7] shadow-[0_2px_10px_-2px_rgba(20,53,44,0.45)] ring-1 ring-inset ring-white/15 dark:from-[#2c6b5a] dark:to-[#183b31]",
        )}
      >
        <BrandMarkSvg className="h-5 w-5" />
      </span>
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "font-serif text-[19px] font-semibold tracking-[-0.02em]",
              isInverted ? "text-white" : "text-foreground",
            )}
          >
            Mentalisty
          </span>
          <span
            className={cn(
              "text-[10px] font-medium uppercase tracking-[0.14em] mt-1",
              isInverted ? "text-white/70" : "text-muted-foreground",
            )}
          >
            Psicologia Clínica
          </span>
        </span>
      ) : null}
    </span>
  );

  return href ? <Link href={href}>{content}</Link> : content;
}

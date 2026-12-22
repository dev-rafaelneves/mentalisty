import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandLogo({
  href = "/",
  compact = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
        <svg
          width="20"
          height="20"
          viewBox="0 0 128 128"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M28 92V44.5C28 40.91 32.22 39.01 34.89 41.41L64 68L93.11 41.41C95.78 39.01 100 40.91 100 44.5V92"
            stroke="currentColor"
            strokeWidth="12"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="64" cy="34" r="8" fill="#CBE2D5" />
        </svg>
      </span>
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span className="font-serif text-lg font-semibold tracking-tight text-foreground">
            Mentalisty
          </span>
          <span className="text-[11px] font-medium text-muted-foreground mt-0.5">
            Consultório Seguro
          </span>
        </span>
      ) : null}
    </span>
  );

  return href ? <Link href={href}>{content}</Link> : content;
}

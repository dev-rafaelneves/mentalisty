import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 active:scale-[0.985] cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground hover:bg-primary-hover shadow-[0_1px_2px_rgba(20,53,44,0.18),0_4px_12px_-4px_rgba(20,53,44,0.32)]",
        secondary:
          "bg-surface-muted text-foreground hover:bg-border/70 border border-border",
        outline:
          "border border-border bg-surface text-foreground hover:border-border-strong hover:bg-surface-muted/70",
        terracotta:
          "bg-terracotta text-terracotta-button-foreground hover:opacity-92 shadow-[0_1px_2px_rgba(122,66,36,0.22)]",
        ghost:
          "text-muted-foreground hover:bg-surface-muted/80 hover:text-foreground",
        danger: "bg-danger text-danger-foreground hover:opacity-92",
      },
      size: {
        sm: "h-8.5 px-3 text-xs",
        md: "h-10 px-4",
        lg: "h-11.5 px-6 text-[15px]",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/65 transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-60",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[96px] w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/65 transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-60",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export function FieldLabel({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "block text-[13px] font-medium text-foreground mb-1.5",
        className,
      )}
      {...props}
    />
  );
}

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-surface shadow-[var(--shadow-card)] transition-colors",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-6 pb-4", className)} {...props} />;
}

export function CardBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-6 pt-0", className)} {...props} />;
}

const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      tone: {
        neutral:
          "bg-surface-muted text-muted-foreground border border-border/60",
        sage: "bg-accent text-accent-foreground border border-primary/15",
        terracotta:
          "bg-terracotta-soft text-terracotta-foreground border border-terracotta/20",
        success:
          "bg-emerald-50 text-emerald-800 border border-emerald-200/80 dark:bg-emerald-950/55 dark:text-emerald-200 dark:border-emerald-800/70",
        warning:
          "bg-amber-50 text-amber-900 border border-amber-200/80 dark:bg-amber-950/55 dark:text-amber-200 dark:border-amber-800/70",
        danger:
          "bg-red-50 text-red-800 border border-red-200/80 dark:bg-red-950/55 dark:text-red-200 dark:border-red-800/70",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props} />
  );
}

export function AlertBanner({
  tone = "neutral",
  title,
  children,
  className,
}: {
  tone?: "neutral" | "success" | "warning" | "danger";
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const styles = {
    neutral: "border-border bg-surface-muted/70 text-foreground",
    success:
      "border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/45 dark:text-emerald-100",
    warning:
      "border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-100",
    danger:
      "border-red-200 bg-red-50/80 text-red-950 dark:border-red-800/70 dark:bg-red-950/45 dark:text-red-100",
  }[tone];

  const isAssertive = tone === "danger";
  const isAlert = tone === "danger" || tone === "warning";

  return (
    <div
      role={isAlert ? "alert" : "status"}
      aria-live={isAssertive ? "assertive" : "polite"}
      aria-atomic="true"
      className={cn("rounded-xl border px-4 py-3 text-sm", styles, className)}
    >
      {title ? <p className="font-semibold mb-0.5">{title}</p> : null}
      <div>{children}</div>
    </div>
  );
}

export function SkipToContentLink({
  href = "#main-content",
  label = "Pular para o conteúdo principal",
}: {
  href?: string;
  label?: string;
}) {
  return (
    <a
      href={href}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:inline-flex focus:items-center focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-[var(--shadow-elevated)] focus:outline-none focus:ring-2 focus:ring-primary/50 focus:ring-offset-2 focus:ring-offset-background"
    >
      {label}
    </a>
  );
}

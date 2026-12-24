import { AlertTriangle, RotateCw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { GlowCard } from "@/components/GlowCard";
import { Button } from "@/components/ui/button";
import CountUp from "@/components/reactbits/CountUp";
import { delay } from "@/lib/effects";
import { cn } from "@/lib/utils";

/** Page width and padding used by every signed-in page (Stitch: max-w-5xl, 32/48px padding). */
export function PageBody({
  children,
  wide = false,
  className,
}: {
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-8 px-5 py-8 sm:px-8 lg:px-12",
        wide ? "max-w-7xl" : "max-w-5xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <title>{`${title} | FeeLens AI`}</title>
      <div className="flex max-w-prose flex-col gap-1">
        <h1 className="text-headline-lg font-semibold">{title}</h1>
        {description && (
          <p className="text-body-md text-muted-foreground">{description}</p>
        )}
      </div>
      {actions}
    </header>
  );
}

/** Public page section heading (Landing, How it works; needs useReveal on the page): small uppercase eyebrow + title (+ optional line of text). */
export function SectionHead({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <p className="eyebrow reveal">{eyebrow}</p>
      <h2
        id={id}
        className="reveal text-headline-lg font-semibold sm:text-display-sm"
        style={delay(1)}
      >
        {title}
      </h2>
      {children && (
        <p
          className="reveal text-body-md text-muted-foreground"
          style={delay(2)}
        >
          {children}
        </p>
      )}
    </div>
  );
}

/** Stitch card: charcoal surface, 1px border, 12px radius. */
export function Panel({
  children,
  className,
  as = "section",
  glow = true,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "article" | "div" | "aside";
  /** false for panels that hold a dense table: there only the rows highlight. */
  glow?: boolean;
} & Record<string, unknown>) {
  if (!glow) {
    const Tag = as;
    return (
      <Tag className={cn("rounded-xl border bg-card", className)} {...rest}>
        {children}
      </Tag>
    );
  }
  return (
    <GlowCard as={as} className={className} {...rest}>
      {children}
    </GlowCard>
  );
}

/** A load failed (or took longer than 15 s): say what happened and offer to try again. Never an endless skeleton. */
export function LoadError({
  title = "This could not load",
  message,
  onRetry,
  retrying = false,
  className,
}: {
  title?: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-error-container/40 px-6 py-10 text-center",
        className,
      )}
    >
      <span className="inline-flex size-10 items-center justify-center rounded-lg border border-destructive/40 bg-background text-destructive">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </span>
      <h2 className="text-title-md font-medium">{title}</h2>
      <p className="max-w-md text-body-md text-muted-foreground">{message}</p>
      <Button variant="outline" onClick={onRetry} disabled={retrying}>
        <RotateCw
          className={cn(retrying && "motion-safe:animate-spin")}
          aria-hidden="true"
        />
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  );
}

/** What to show instead of made-up data: what will be here, and what to do now. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 px-6 py-12 text-center",
        className,
      )}
    >
      <span className="inline-flex size-10 items-center justify-center rounded-lg border bg-background text-muted-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h2 className="text-title-md font-medium">{title}</h2>
      {children && (
        <p className="max-w-sm text-body-md text-muted-foreground">
          {children}
        </p>
      )}
      {action}
    </div>
  );
}

/**
 * Stat card (CivicPulse style): small uppercase label, tiny icon, big number, a note and a thin
 * lime progress line. `value` undefined = still loading (skeleton); `progress` 0..1, left out = no line.
 */
export function StatCard({
  icon: Icon,
  label,
  value,
  note,
  progress,
  tone = "primary",
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode | undefined;
  note?: string;
  progress?: number;
  tone?: "primary" | "warning";
}) {
  return (
    <GlowCard as="article" className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="eyebrow">{label}</h2>
        <Icon
          className={cn(
            "size-4",
            tone === "warning" ? "text-warning" : "text-primary-icon",
          )}
          aria-hidden="true"
        />
      </div>
      {value === undefined ? (
        <span className="h-9 w-16 animate-pulse rounded-md bg-muted" />
      ) : (
        <p className="font-mono text-display-sm font-semibold">
          {/* Numbers count up each time the card scrolls into view (React Bits Count Up). */}
          {typeof value === "number" ? (
            <CountUp to={value} separator="," duration={1} replayOnView />
          ) : (
            value
          )}
        </p>
      )}
      {progress !== undefined && (
        <span aria-hidden="true" className="h-0.5 overflow-hidden rounded-full bg-border">
          <span
            className={cn(
              "block h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none",
              tone === "warning" ? "bg-warning" : "bg-primary-icon",
            )}
            style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }}
          />
        </span>
      )}
      {note && <p className="text-label-sm text-faint">{note}</p>}
    </GlowCard>
  );
}

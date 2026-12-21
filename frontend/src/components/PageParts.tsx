import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { GlowCard } from "@/components/GlowCard";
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

import { Link } from "react-router";
import { cn } from "@/lib/utils";

/** The FeeLens AI mark from the Stitch design: a document frame, two text lines and a green dot. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card",
        className,
      )}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="12"
          height="12"
          rx="2.5"
          className="stroke-primary-icon"
          strokeWidth="1.5"
        />
        <path
          d="M5.5 6H10.5M5.5 8.5H8.5"
          className="stroke-foreground"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="10.5" cy="10.5" r="1.5" className="fill-primary-icon" />
      </svg>
    </span>
  );
}

export function Logo({
  className,
  hideName = false,
}: {
  className?: string;
  hideName?: boolean;
}) {
  return (
    <Link
      to="/"
      aria-label={hideName ? "FeeLens AI home" : undefined}
      className={cn(
        "group/logo inline-flex min-h-11 items-center gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {/* Hover / keyboard focus: soft green glow, icon grows a little, name brightens. */}
      <LogoMark className="transition-[box-shadow,transform] duration-250 ease-out group-hover/logo:scale-105 group-hover/logo:shadow-[0_0_20px_color-mix(in_oklab,var(--primary)_40%,transparent)] group-focus-visible/logo:scale-105 group-focus-visible/logo:shadow-[0_0_20px_color-mix(in_oklab,var(--primary)_40%,transparent)] motion-reduce:transition-none" />
      {!hideName && (
        <span className="text-title-md font-semibold tracking-tight whitespace-nowrap text-foreground/85 transition-colors duration-250 group-hover/logo:text-foreground group-focus-visible/logo:text-foreground">
          FeeLens AI
        </span>
      )}
    </Link>
  );
}

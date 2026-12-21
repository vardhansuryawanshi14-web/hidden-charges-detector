import type { CSSProperties, ReactNode } from "react";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** React Bits SpotlightCard in the Stitch card style: a faint green light follows the pointer on hover. */
export function Spotlight({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const theme = useTheme();
  return (
    <SpotlightCard
      theme={theme}
      // Effect props need real colour values (CLAUDE.md exception): the theme's green accent.
      spotlightColor="#10B981"
      intensity={theme === "dark" ? 0.09 : 0.06}
      className={cn("h-full rounded-xl! p-6!", className)}
      style={
        {
          "--spotlight-card-surface": "var(--card)",
          "--spotlight-card-border": "var(--border)",
          "--spotlight-card-shadow": "none",
        } as CSSProperties
      }
    >
      {children}
    </SpotlightCard>
  );
}

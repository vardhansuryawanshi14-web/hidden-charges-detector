import type { ReactNode } from "react";
import { GlowCard } from "@/components/GlowCard";
import { cn } from "@/lib/utils";

/** Landing step card: the shared FeeLens hover glow (green edge light + soft inner spotlight). */
export function Spotlight({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <GlowCard className={cn("h-full p-6", className)}>{children}</GlowCard>;
}

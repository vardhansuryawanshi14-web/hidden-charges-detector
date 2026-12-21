// React Bits Border Glow, recoloured to the FeeLens green and the card surface of each theme.
// The glow follows the pointer near the edge; it never animates by itself.
import type { ReactNode } from "react";
import BorderGlow from "@/components/reactbits/BorderGlow";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function GlowCard({
  children,
  className,
  radius = 12,
  glass = false,
}: {
  children: ReactNode;
  className?: string;
  radius?: number;
  /** See-through card (auth pages over Liquid Ether): black/50 or white/60 plus a backdrop blur. */
  glass?: boolean;
}) {
  const theme = useTheme();
  return (
    <BorderGlow
      // Effect props need real values: --card per theme, green as HSL "h s l" for the edge light.
      backgroundColor={
        glass
          ? theme === "dark"
            ? "rgba(9, 9, 11, 0.5)"
            : "rgba(255, 255, 255, 0.6)"
          : theme === "dark"
            ? "#121215"
            : "#FAFAFA"
      }
      glowColor="160 84 45"
      colors={["#10B981", "#34D399", "#059669"]}
      borderRadius={radius}
      glowRadius={28}
      glowIntensity={theme === "dark" ? 0.9 : 0.6}
      fillOpacity={0.25}
      className={cn(glass && "backdrop-blur-xl", className)}
    >
      {children}
    </BorderGlow>
  );
}

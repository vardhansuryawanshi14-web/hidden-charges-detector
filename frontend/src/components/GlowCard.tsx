// React Bits Border Glow, recoloured to the FeeLens green and the card surface of each theme.
// The glow follows the pointer near the edge; it never animates by itself.
import type { ReactNode } from "react";
import BorderGlow from "@/components/reactbits/BorderGlow";
import { useTheme } from "@/lib/theme";

export function GlowCard({
  children,
  className,
  radius = 12,
}: {
  children: ReactNode;
  className?: string;
  radius?: number;
}) {
  const theme = useTheme();
  return (
    <BorderGlow
      // Effect props need real values: --card per theme, green as HSL "h s l" for the edge light.
      backgroundColor={theme === "dark" ? "#121215" : "#FAFAFA"}
      glowColor="160 84 45"
      colors={["#10B981", "#34D399", "#059669"]}
      borderRadius={radius}
      glowRadius={28}
      glowIntensity={theme === "dark" ? 0.9 : 0.6}
      fillOpacity={0.25}
      className={className}
    >
      {children}
    </BorderGlow>
  );
}

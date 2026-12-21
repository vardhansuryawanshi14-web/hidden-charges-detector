// React Bits Liquid Ether as a dim, calm full-screen background (Landing, Sign In / Sign Up, Forgot password).
// It pauses itself when the tab is hidden or the canvas is off-screen.
// Lazy-loaded and only on capable desktops (useRichEffects); otherwise nothing renders (plain background).
import { lazy, Suspense } from "react";
import { useRichEffects } from "@/lib/effects";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const LiquidEther = lazy(() => import("@/components/reactbits/LiquidEther"));

export function EtherBackground({ className }: { className?: string }) {
  const rich = useRichEffects();
  const theme = useTheme();
  if (!rich) return null;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "absolute inset-0 -z-10 opacity-30 dark:opacity-40",
        className,
      )}
    >
      <Suspense fallback={null}>
        {/* Effect props need real colours: FeeLens lime, deep olive to bright lime (darker in light mode so it shows on white). */}
        <LiquidEther
          colors={theme === "dark" ? ["#3F5208", "#C6F432", "#E4FF8A"] : ["#4D7C0F", "#84CC16", "#C6F432"]}
          lightMode={theme === "light"}
          intensity={1.1}
          autoIntensity={1.15}
          autoSpeed={0.28}
          mouseForce={15}
          cursorSize={140}
          resolution={0.5}
          maxDevicePixelRatio={1.5}
          clickBurst={false}
        />
      </Suspense>
    </div>
  );
}

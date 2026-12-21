// React Bits Liquid Ether as a calm full-screen background (Landing, Sign In / Sign Up, Forgot password).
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
        "absolute inset-0 -z-10 opacity-35 dark:opacity-55",
        className,
      )}
    >
      <Suspense fallback={null}>
        {/* Effect props need real colours: FeeLens green with a touch of teal. */}
        <LiquidEther
          colors={["#0D9488", "#10B981", "#34D399"]}
          lightMode={theme === "light"}
          intensity={1.3}
          autoIntensity={1.45}
          autoSpeed={0.4}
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

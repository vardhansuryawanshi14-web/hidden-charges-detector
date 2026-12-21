// React Bits Liquid Ether as a page background (Landing hero, Sign In / Sign Up, Forgot password).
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
        "absolute inset-0 -z-10 opacity-60 dark:opacity-90",
        className,
      )}
    >
      <Suspense fallback={null}>
        {/* Effect props need real colours: FeeLens green with a touch of teal. */}
        <LiquidEther
          colors={["#0D9488", "#10B981", "#34D399"]}
          lightMode={theme === "light"}
          intensity={2.2}
          autoIntensity={2.4}
          autoSpeed={0.4}
          mouseForce={24}
          cursorSize={140}
          resolution={0.5}
          maxDevicePixelRatio={1.5}
          clickBurst={false}
        />
      </Suspense>
    </div>
  );
}

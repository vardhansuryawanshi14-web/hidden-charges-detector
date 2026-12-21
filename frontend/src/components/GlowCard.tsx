// FeeLens card with a hover glow in the style of React Bits "Border Glow" / Magic Bento edge light:
// a green light on the card's border that follows the pointer, plus a soft spotlight inside the card.
// The look lives in the `.glow-card` class (index.css); this file only tracks the pointer.
// shadcn <Card> and <Panel> use the same class, so every card on the site glows the same way.
import {
  useId,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";

/** One listener for the whole page: tells every glow card under the pointer where the pointer is. */
function trackPointer(event: PointerEvent) {
  let card = (event.target as Element | null)?.closest?.<HTMLElement>(".glow-card");
  while (card) {
    const box = card.getBoundingClientRect();
    card.style.setProperty("--glow-x", `${event.clientX - box.left}px`);
    card.style.setProperty("--glow-y", `${event.clientY - box.top}px`);
    card = card.parentElement?.closest<HTMLElement>(".glow-card") ?? null;
  }
}
if (typeof document !== "undefined") {
  document.addEventListener("pointermove", trackPointer, { passive: true });
}

/**
 * A few small lime dots drifting up behind the card's content (decorative; styles: `.particle` in index.css).
 * Positions come from the card's id, so cards next to each other do not move in step.
 */
function Particles() {
  const seed = [...useId()].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7);
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]"
    >
      {Array.from({ length: 6 }, (_, i) => {
        const r = (n: number) => Math.abs(Math.sin(seed + i * 12.9898 + n * 78.233)) % 1;
        return (
          <span
            key={i}
            className="particle"
            style={
              {
                left: `${6 + r(1) * 88}%`,
                "--dur": `${8 + r(2) * 6}s`,
                "--delay": `${-r(3) * 12}s`,
                "--drift": `${(r(4) - 0.5) * 28}px`,
                "--rest": `${15 + r(5) * 70}%`,
              } as CSSProperties
            }
          />
        );
      })}
    </span>
  );
}

export function GlowCard({
  as: Tag = "div",
  glass = false,
  particles = true,
  className,
  children,
  ...rest
}: {
  as?: ElementType;
  /** See-through card (auth pages over Liquid Ether): half-transparent background plus a backdrop blur. */
  glass?: boolean;
  /** Small floating lime dots behind the content (default on). */
  particles?: boolean;
} & HTMLAttributes<HTMLElement>) {
  return (
    <Tag
      className={cn(
        "glow-card isolate rounded-xl border",
        glass ? "bg-background/55 backdrop-blur-xl" : "bg-card",
        className,
      )}
      {...rest}
    >
      {particles && <Particles />}
      {children}
    </Tag>
  );
}

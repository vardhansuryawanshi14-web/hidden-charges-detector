import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
} from "react";

// Heavy WebGL effects (Liquid Ether, Magic Bento motion) run only on capable screens:
// not with "reduce motion", not on phones / touch-first devices, not with Data Saver or little memory.
const QUERY =
  "(prefers-reduced-motion: reduce), (max-width: 767px), (pointer: coarse)";

function lowPower(): boolean {
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  return (
    Boolean(nav.connection?.saveData) ||
    (nav.deviceMemory !== undefined && nav.deviceMemory <= 4)
  );
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** True when heavy animated effects may run; false means: show the static fallback. */
export function useRichEffects(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !window.matchMedia(QUERY).matches && !lowPower(),
    () => false,
  );
}

const MOTION = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (onChange: () => void) => {
  const media = window.matchMedia(MOTION);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

/** True when the user asked the system for less motion. */
export const useReducedMotion = () =>
  useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(MOTION).matches,
    () => true,
  );

/** True while the CSS media query matches (e.g. '(max-width: 767px)'). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** True once the page is scrolled past `offset` px (for the navbar's stronger glass). */
export function useScrolled(offset = 8): boolean {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("scroll", onChange, { passive: true });
      return () => window.removeEventListener("scroll", onChange);
    },
    () => window.scrollY > offset,
    () => false,
  );
}

/** Scroll reveal: every `.reveal` element inside the returned ref gets `.is-in` while it is in view
 *  (CSS in index.css does the blur-in + slide up; reduced motion shows it at once). Elements added later,
 *  such as the accuracy strip after its data loads, are picked up too. */
export function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const seen = new IntersectionObserver(
      (entries) => {
        // In view: show; out of view: hide again, so it replays on the way back (like the hero).
        for (const entry of entries)
          entry.target.classList.toggle("is-in", entry.isIntersecting);
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
    );
    const watch = () =>
      node
        .querySelectorAll(".reveal")
        .forEach((el) => seen.observe(el));
    watch();
    const added = new MutationObserver(watch);
    added.observe(node, { childList: true, subtree: true });
    return () => {
      seen.disconnect();
      added.disconnect();
    };
  }, []);
  return root;
}

/** Stagger for the nth revealed item. */
export const delay = (i: number) => ({ "--reveal-delay": `${i * 150}ms` }) as CSSProperties;

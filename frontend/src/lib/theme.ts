import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";

// The <html class="dark"> is the single source of truth. index.html sets it before the first paint.
const listeners = new Set<() => void>();
const root = document.documentElement;

const currentTheme = (): Theme =>
  root.classList.contains("dark") ? "dark" : "light";

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Switch the whole page to a theme and remember the choice. */
export function setTheme(theme: Theme) {
  root.classList.toggle("dark", theme === "dark");
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#09090B" : "#FFFFFF");
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // Storage can be blocked (private mode). The theme still changes for this visit.
  }
  listeners.forEach((listener) => listener());
}

export const useTheme = () => useSyncExternalStore(subscribe, currentTheme);

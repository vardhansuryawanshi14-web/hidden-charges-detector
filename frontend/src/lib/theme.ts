import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";
/** What the person chose on the Profile page; "system" follows the device setting. */
export type ThemeChoice = Theme | "system";

// The <html class="dark"> is the single source of truth. index.html sets it before the first paint.
const listeners = new Set<() => void>();
const root = document.documentElement;
const deviceDark = window.matchMedia("(prefers-color-scheme: dark)");

function savedChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem("theme");
    return saved === "light" || saved === "system" ? saved : "dark";
  } catch {
    return "dark"; // storage blocked (private mode): dark is the default
  }
}

let choice = savedChoice();

const currentTheme = (): Theme =>
  root.classList.contains("dark") ? "dark" : "light";

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function apply(theme: Theme) {
  root.classList.toggle("dark", theme === "dark");
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#0B0B0C" : "#FFFFFF");
  listeners.forEach((listener) => listener());
}

/** Switch the whole page to a theme (or to the device setting) and remember the choice. */
export function setTheme(next: ThemeChoice) {
  choice = next;
  try {
    localStorage.setItem("theme", next);
  } catch {
    // Storage can be blocked (private mode). The theme still changes for this visit.
  }
  apply(next === "system" ? (deviceDark.matches ? "dark" : "light") : next);
}

// "System": follow the device when it switches between dark and light.
deviceDark.addEventListener("change", () => {
  if (choice === "system") apply(deviceDark.matches ? "dark" : "light");
});

export const useTheme = () => useSyncExternalStore(subscribe, currentTheme);
export const useThemeChoice = () => useSyncExternalStore(subscribe, () => choice);

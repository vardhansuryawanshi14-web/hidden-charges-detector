// The site's toasts. Use this instead of importing from "sonner", so every toast follows the same rules:
// success closes after 3 s, errors and warnings after 6 s, and the same message is never on screen twice.
// Look and position: components/ui/sonner.tsx and ".feelens-toaster" in index.css.
import { toast as sonner, type ExternalToast } from "sonner";

const show =
  (type: "success" | "error" | "warning" | "loading", duration: number) =>
  (message: string, options?: ExternalToast) =>
    // The message is the id: showing it again updates the toast that is already there.
    sonner[type](message, { id: message, duration, ...options });

export const toast = {
  success: show("success", 3000),
  error: show("error", 6000),
  warning: show("warning", 6000),
  /** Stays until dismissed. */
  loading: show("loading", Infinity),
  dismiss: (id: string | number) => sonner.dismiss(id),
};

import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !publishableKey) {
  throw new Error(
    "VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is missing. Copy frontend/.env.example to frontend/.env.",
  );
}

/** The /auth/callback address as it arrived (supabase-js clears it once it has read the tokens). */
export const callbackParams = new URLSearchParams(
  window.location.pathname === "/auth/callback"
    ? window.location.hash.slice(1) || window.location.search
    : "",
);

/** Browser client for login. It uses the publishable key only; the secret key never leaves the backend. */
export const supabase = createClient(url, publishableKey);

/** A second client that keeps its session in memory only and ignores the page address (see ConfirmEmail). */
export const createMemoryClient = () =>
  createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: "feelens-confirm-check",
    },
  });

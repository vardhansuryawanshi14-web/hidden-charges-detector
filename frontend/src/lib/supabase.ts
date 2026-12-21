import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !publishableKey) {
  throw new Error(
    "VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is missing. Copy frontend/.env.example to frontend/.env.",
  );
}

/** Set before leaving for Google, so the user comes back to the page they wanted. */
export const RETURN_KEY = "feelens:return-to";

/** The /auth/callback address as it arrived (supabase-js clears it once it has read the tokens). */
export const callbackParams = new URLSearchParams(
  window.location.pathname === "/auth/callback"
    ? window.location.hash.slice(1) || window.location.search
    : "",
);

/** Browser client for login. It uses the publishable key only; the secret key never leaves the backend. */
export const supabase = createClient(url, publishableKey);

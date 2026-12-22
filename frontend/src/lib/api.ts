import { toast } from "sonner";

const API_URL = import.meta.env.VITE_API_URL;

/** The backend answered with an error. `message` is the backend's own "detail" text. */
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Free hosting puts the backend to sleep after 15 idle minutes; the next request then waits up to a minute.
const AWAKE_MS = 14 * 60_000; // answered this recently = still awake
const WAKE_LIMIT_MS = 120_000;
const WAKING_TOAST = "waking-server";
let lastAnswer = 0;
let waking: Promise<void> | null = null;

/** Resolves once the backend answers. Shows a "waking up" message while it does not, and gives up after 2 minutes.
 *  Every backend call waits for this first, so a sleeping server never looks like an error. */
export function serverAwake(): Promise<void> {
  if (Date.now() - lastAnswer < AWAKE_MS) return Promise.resolve();
  waking ??= wakeServer().finally(() => {
    waking = null;
  });
  return waking;
}

async function wakeServer() {
  const deadline = Date.now() + WAKE_LIMIT_MS;
  // An awake server answers well before this, so the message does not flash on a normal visit.
  const notice = setTimeout(
    () =>
      toast.loading("Waking up the server, this can take a minute", {
        id: WAKING_TOAST,
        duration: Infinity,
      }),
    2500,
  );
  try {
    for (;;) {
      try {
        const response = await fetch(`${API_URL}/healthz`, {
          cache: "no-store",
          signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
        });
        if (response.ok) {
          lastAnswer = Date.now();
          return;
        }
      } catch {
        // Not up yet (or no internet): decided below.
      }
      if (!navigator.onLine || Date.now() >= deadline)
        throw new ApiError(
          0,
          "Could not reach the server. Check your connection and try again.",
        );
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  } finally {
    clearTimeout(notice);
    toast.dismiss(WAKING_TOAST);
  }
}

async function request<T>(
  path: string,
  init: RequestInit,
  headers: Headers,
): Promise<T> {
  // A JSON string body needs this header; FormData (file upload) sets its own.
  if (typeof init.body === "string")
    headers.set("Content-Type", "application/json");
  await serverAwake();
  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  lastAnswer = Date.now();
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      typeof body?.detail === "string"
        ? body.detail
        : `Request failed (${response.status})`,
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

/** Call a public endpoint (no login, no token). */
export const publicApi = <T>(path: string, init: RequestInit = {}) =>
  request<T>(path, init, new Headers(init.headers));

/** Call a protected endpoint: sends the logged-in user's Supabase token. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  // Loaded on demand, so public pages do not download the Supabase library.
  const { supabase } = await import("./supabase");
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session)
    headers.set("Authorization", `Bearer ${data.session.access_token}`);
  try {
    return await request<T>(path, init, headers);
  } catch (error) {
    // Blocked while signed in: the backend refuses every call, so end the session with a clear message.
    if (
      error instanceof ApiError &&
      error.status === 403 &&
      error.message === "This account is blocked"
    ) {
      await supabase.auth.signOut();
      toast.error("This account is blocked", {
        id: "account-blocked", // same id as BLOCKED_TOAST in AuthContext: shown once
        description: "You have been signed out.",
      });
    }
    throw error;
  }
}

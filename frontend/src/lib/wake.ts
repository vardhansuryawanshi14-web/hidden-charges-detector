// Waking the backend. Free hosting puts it to sleep after 15 idle minutes; the next request then waits up to a minute.
import { useSyncExternalStore } from "react";

const AWAKE_MS = 14 * 60_000; // answered this recently = still awake
const WAKE_LIMIT_MS = 120_000;
const TRY_MS = 5_000; // one try; short, so a lost request cannot hold everything up
const PAUSE_MS = 1_000;

let lastAnswer = 0;
let deadline = 0;
let waking: Promise<boolean> | null = null;
let waiting = 0; // requests the user needs that are held back until the server answers
const listeners = new Set<() => void>();

const addWaiting = (change: 1 | -1) => {
  waiting += change;
  listeners.forEach((listener) => listener());
};

/** Call after every answer from the backend. */
export const serverAnswered = () => {
  lastAnswer = Date.now();
};

/** True once the backend answers, false when it does not within 2 minutes (or there is no internet).
 *  quiet: a background call; it never counts as something the user is waiting for. */
export async function wakeServer({ quiet = false } = {}): Promise<boolean> {
  if (Date.now() - lastAnswer < AWAKE_MS) return true;
  deadline = Date.now() + WAKE_LIMIT_MS; // someone who joins a running wake-up gets the full time too
  waking ??= poll().finally(() => {
    waking = null;
  });
  if (quiet) return waking;
  addWaiting(1);
  try {
    return await waking;
  } finally {
    addWaiting(-1); // answered or given up: the message goes away in both cases
  }
}

async function poll(): Promise<boolean> {
  for (;;) {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/healthz`, {
        cache: "no-store",
        signal: AbortSignal.timeout(TRY_MS),
      });
      if (response.ok) {
        serverAnswered();
        return true;
      }
    } catch {
      // Not up yet (or no internet): decided below.
    }
    if (!navigator.onLine || Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
}

/** True while a request the user needs is waiting for the server to wake up. */
export const useWaitingForServer = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting > 0,
  );

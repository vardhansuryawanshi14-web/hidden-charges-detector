// "Waking up the server" toast. Only the app shell renders this, so public pages can never show it.
import { useEffect } from "react";
import { toast } from "@/lib/toast";
import { useWaitingForServer } from "@/lib/wake";

const MESSAGE = "Waking up the server, this can take a minute";
/** An awake server answers well before this, so the message does not flash on a normal visit. */
const SHOW_AFTER_MS = 2500;

export function WakingNotice() {
  const waiting = useWaitingForServer();
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => toast.loading(MESSAGE), SHOW_AFTER_MS);
    // Runs when the wait is over and when the user leaves the app pages.
    return () => {
      clearTimeout(timer);
      toast.dismiss(MESSAGE);
    };
  }, [waiting]);
  return null;
}

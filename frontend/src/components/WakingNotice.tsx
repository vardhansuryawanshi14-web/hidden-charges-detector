// "Waking up the server" message. Only the app shell renders it, so public pages can never show it.
import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { useWaitingForServer } from "@/lib/wake";

/** An awake server answers well before this, so the message does not flash on a normal visit. */
const SHOW_AFTER_MS = 2500;

export function WakingNotice() {
  const waiting = useWaitingForServer();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), SHOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [waiting]);

  return (
    // bottom-24: above the Results dock and the assistant button. The box stays mounted for screen readers.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-5"
    >
      {waiting && slow && (
        <p className="flex items-center gap-3 rounded-lg border bg-popover px-4 py-3 text-label-md text-popover-foreground shadow-lg">
          <Spinner aria-hidden="true" role={undefined} aria-label={undefined} />
          Waking up the server, this can take a minute
        </p>
      )}
    </div>
  );
}

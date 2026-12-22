import { useCallback, useEffect, useState } from "react";

/** Seconds left, counting down to 0, and a function that starts again. Used by the "Resend" buttons. */
export function useCountdown(seconds: number): [number, () => void] {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, useCallback(() => setLeft(seconds), [seconds])];
}

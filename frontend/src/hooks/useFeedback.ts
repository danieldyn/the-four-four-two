import { useCallback, useEffect, useRef, useState } from "react";

export interface Feedback {
  message: string | null;
  show: (message: string, durationMs: number) => void;
}

/**
 * Holds one temporary message. `show` replaces the current message and restarts
 * the timer. When the timer ends the message becomes null. The timer is cleared
 * on unmount.
 */
export function useFeedback(): Feedback {
  const [message, setMessage] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const show = useCallback(
    (next: string, durationMs: number) => {
      clearTimer();
      setMessage(next);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setMessage(null);
      }, durationMs);
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  return { message, show };
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BOOKING_COPY } from "@/lib/booking-copy";
import { useLocale } from "@/lib/i18n/locale-context";

/** "14:05" for 14 minutes 5 seconds; never below "0:00". */
export function formatTimeLeft(milliseconds: number): string {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * Time left on a paid hold (issue #64), ticking each second. When it runs out the page reloads its
 * data, so the guest sees the hold has ended and can book again. Shows nothing until it has read
 * the clock in the browser, so the server's and the browser's first render agree.
 */
export function HoldCountdown({ until }: { until: string }) {
  const copy = BOOKING_COPY[useLocale()];
  const router = useRouter();
  const [left, setLeft] = useState<number | null>(null);
  const ends = new Date(until).getTime();
  // Once per hold, however often the effect re-runs.
  const refreshed = useRef(false);

  useEffect(() => {
    const tick = () => {
      const remaining = ends - Date.now();
      setLeft(remaining);
      if (remaining <= 0 && !refreshed.current) {
        refreshed.current = true;
        clearInterval(timer);
        router.refresh();
      }
    };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [ends, router]);

  if (left === null) return null;
  return (
    <p role="timer" className="text-base font-semibold tabular-nums text-clay">
      {left > 0 ? copy.holdLeft(formatTimeLeft(left)) : copy.holdEnded}
    </p>
  );
}

"use client";

import { useSyncExternalStore } from "react";
import SplitFlapText from "@/components/react-bits/split-flap-text";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * The home page heading's departure board (issue #47): it flips through kinds of event, like a
 * station board flips through departures. Decoration only; the heading reads its full words to
 * screen readers. With reduced motion it holds still on the first kind.
 */
export function KindBoard({ kinds }: { kinds: readonly string[] }) {
  // The server renders the first kind either way, so the first paint never waits on script.
  const isStill = useSyncExternalStore(subscribe, () => window.matchMedia(REDUCED_MOTION).matches, () => false);
  return (
    <SplitFlapText
      aria-hidden="true"
      words={isStill ? kinds.slice(0, 1) : [...kinds]}
      intro={false}
      padTo={0}
      charset="ABCDEFGHIJKLMNOPRSTUVWY-5"
      flipsPerChar={5}
      cycleDelay={2600}
      // Ten tiles must fit a 320px phone, even with large default text (WCAG reflow).
      fontSize="min(0.8em, 10vw)"
      gap="0.05em"
      tileRadius="0.08em"
      depth={0.35}
      tileColor="var(--pitch)"
      textColor="var(--chalk)"
      style={{ fontFamily: "var(--font-display)", fontStretch: "75%", fontWeight: 560 }}
      className="max-w-full align-middle"
    />
  );
}

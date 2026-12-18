"use client";

import { useState } from "react";
import { bookingTotalSantim, clampSpots, type EventListing } from "@/lib/events/rules";
import { formatEtb } from "@/lib/format";
import { LANDING_COPY } from "@/lib/landing-copy";

type SpotPickerProps = {
  event: EventListing;
};

const copy = LANDING_COPY.reserve;

/** Preview of choosing how many spots to book. Nothing is submitted. */
export function SpotPicker({ event }: SpotPickerProps) {
  const [spots, setSpots] = useState(() => clampSpots(1, event.spotsLeft));
  const max = clampSpots(Number.POSITIVE_INFINITY, event.spotsLeft);
  const total = bookingTotalSantim(event.priceSantim, spots);
  const stepClass =
    "grid size-12 place-items-center rounded-lg text-2xl ring-1 ring-rule ring-inset hover:bg-rule/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-6 border-t border-rule pt-5">
        <div className="grid gap-2">
          <p id="spots-label" className="text-sm text-muted">
            {copy.spotsLabel}
          </p>
          <div className="flex items-center gap-3" role="group" aria-labelledby="spots-label">
            <button
              type="button"
              className={stepClass}
              aria-label={copy.decrease}
              disabled={spots <= 1}
              onClick={() => setSpots((n) => clampSpots(n - 1, event.spotsLeft))}
            >
              −
            </button>
            <output aria-live="polite" className="min-w-8 text-center text-3xl font-medium tabular-nums">
              {spots}
            </output>
            <button
              type="button"
              className={stepClass}
              aria-label={copy.increase}
              disabled={spots >= max}
              onClick={() => setSpots((n) => clampSpots(n + 1, event.spotsLeft))}
            >
              +
            </button>
          </div>
        </div>
        <div className="grid gap-1 text-right">
          <p className="text-sm text-muted">{copy.total}</p>
          <p data-testid="booking-total" className="font-title text-4xl tabular-nums md:text-5xl">
            {formatEtb(total)}
          </p>
        </div>
      </div>
      <div className="grid gap-2">
        <button
          type="button"
          disabled
          className="min-h-12 w-full rounded-lg bg-clay px-5 py-3 text-lg font-semibold text-on-clay opacity-60 md:w-auto md:justify-self-start"
        >
          {copy.action}
        </button>
        <p className="text-sm text-muted">{copy.note}</p>
      </div>
    </div>
  );
}

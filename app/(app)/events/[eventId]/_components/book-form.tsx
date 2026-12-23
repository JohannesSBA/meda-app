"use client";

import { useActionState, useState } from "react";
import { bookSpotsAction, type BookingFormState } from "@/app/(app)/events/[eventId]/actions";
import { ActionButton } from "@/components/ui/action-button";
import { bookingTotalSantim, clampSpots } from "@/lib/events/rules";
import type { EventPayment } from "@/lib/events/payment";
import { useLocale } from "@/lib/i18n/locale-context";
import { BOOKING_COPY } from "@/lib/booking-copy";

const STEP =
  "grid size-12 place-items-center rounded-lg text-2xl ring-1 ring-rule ring-inset hover:bg-rule/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-40 disabled:hover:bg-transparent";

const initialState: BookingFormState = { error: null };

/** Choose how many spots and book them (issue #29). The server checks everything again. */
export function BookForm({ eventId, priceSantim, payment, spotsLeft }: { eventId: string; priceSantim: number; payment: EventPayment; spotsLeft: number }) {
  const copy = BOOKING_COPY[useLocale()];
  const [state, action, pending] = useActionState(bookSpotsAction, initialState);
  const [spots, setSpots] = useState(() => clampSpots(1, spotsLeft));
  const max = clampSpots(Number.POSITIVE_INFINITY, spotsLeft);

  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="spots" value={spots} />
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="grid gap-2">
          <p id="book-spots-label" className="text-base text-muted">
            {copy.spotsLabel}
          </p>
          <div className="flex items-center gap-3" role="group" aria-labelledby="book-spots-label">
            <button
              type="button"
              className={STEP}
              aria-label={copy.decrease}
              disabled={spots <= 1}
              onClick={() => setSpots((n) => clampSpots(n - 1, spotsLeft))}
            >
              −
            </button>
            <output aria-live="polite" className="min-w-8 text-center text-3xl font-medium tabular-nums">
              {spots}
            </output>
            <button
              type="button"
              className={STEP}
              aria-label={copy.increase}
              disabled={spots >= max}
              onClick={() => setSpots((n) => clampSpots(n + 1, spotsLeft))}
            >
              +
            </button>
          </div>
        </div>
        <div className="grid gap-1 text-right">
          <p className="text-base text-muted">{copy.total}</p>
          <p data-testid="booking-total" className="font-title text-3xl tabular-nums md:text-4xl">
            {copy.totalFor(bookingTotalSantim(priceSantim, spots))}
          </p>
        </div>
      </div>
      <ActionButton type="submit" disabled={pending} className="w-full md:w-auto md:justify-self-start">
        {pending ? copy.booking : copy.bookFree(spots)}
      </ActionButton>
      <p className="text-base text-muted">{payment === "direct" ? copy.direct.note : copy.note(priceSantim)}</p>
      {state.error ? (
        <p role="alert" className="text-base font-medium text-clay">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

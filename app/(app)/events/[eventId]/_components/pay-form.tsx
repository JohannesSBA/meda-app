"use client";

import { useActionState } from "react";
import { payBookingAction, type BookingFormState } from "@/app/(app)/events/[eventId]/actions";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { BOOKING_COPY } from "@/lib/booking-copy";

const initialState: BookingFormState = { error: null };

/** Opens Chapa's checkout for the person's held spots. */
export function PayForm({ eventId, totalSantim }: { eventId: string; totalSantim: number }) {
  const copy = BOOKING_COPY[useLocale()];
  const [state, action, pending] = useActionState(payBookingAction, initialState);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="eventId" value={eventId} />
      <ActionButton type="submit" disabled={pending} className="w-full md:w-auto md:justify-self-start">
        {pending ? copy.paying : copy.pay(totalSantim)}
      </ActionButton>
      {state.error ? (
        <p role="alert" className="text-base font-medium text-clay">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

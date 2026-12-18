"use client";

import { useActionState } from "react";
import { cancelBookingAction, type BookingFormState } from "@/app/(app)/events/[eventId]/actions";
import { ActionButton } from "@/components/ui/action-button";
import { BOOKING_COPY as copy } from "@/lib/booking-copy";

const initialState: BookingFormState = { error: null };

/** Gives the person's spots back. */
export function CancelBookingForm({ eventId }: { eventId: string }) {
  const [state, action, pending] = useActionState(cancelBookingAction, initialState);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="eventId" value={eventId} />
      <ActionButton type="submit" variant="quiet" disabled={pending} className="justify-self-start">
        {pending ? copy.cancelling : copy.cancel}
      </ActionButton>
      {state.error ? (
        <p role="alert" className="text-base font-medium text-clay">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { payBookingAction, type BookingFormState } from "@/app/(app)/events/[eventId]/actions";
import { ActionDock } from "@/components/ui/action-dock";
import { ActionButton } from "@/components/ui/action-button";
import { ActionToast } from "@/components/ui/toaster";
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
      <ActionDock>
        <ActionButton type="submit" disabled={pending} className="md:flex-1">
          {pending ? copy.paying : copy.pay(totalSantim)}
        </ActionButton>
      </ActionDock>
      <ActionToast state={state} />
    </form>
  );
}

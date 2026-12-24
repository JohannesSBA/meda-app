"use client";

import { useActionState } from "react";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import type { ChangeBookingState } from "@/app/(partner)/partner/events/[eventId]/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { fieldErrorOf } from "@/lib/toasts/queue";

type ChangeBookingProps = {
  bookingId: string;
  name: string;
  spots: number;
  /** A guest who has arrived keeps their booking, so there is nothing to cancel. */
  canCancel: boolean;
  changeAction: (previous: ChangeBookingState, formData: FormData) => Promise<ChangeBookingState>;
  cancelAction: () => Promise<ChangeBookingState>;
};

/** Changes how many spots a booking made by hand holds, or cancels it. */
export function ChangeBooking({ bookingId, name, spots, canCancel, changeAction, cancelAction }: ChangeBookingProps) {
  const copy = HAND_BOOKING_COPY[useLocale()];
  const [changed, submitChange, isChanging] = useActionState(changeAction, null);
  const [cancelled, submitCancel, isCancelling] = useActionState(cancelAction, null);
  const spotsId = `spots-${bookingId}`;
  return (
    <details className="w-full">
      <summary aria-label={copy.changeFor(name)} className="min-h-11 w-fit cursor-pointer content-center text-base font-semibold text-clay">
        {copy.change}
      </summary>
      <div className="grid gap-4 py-2">
        <form action={submitChange} className="grid gap-2" noValidate>
          <label htmlFor={spotsId} className={LABEL}>
            {copy.labels.spots}
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-28">
              {/* Keyed by the saved number, so it shows what was saved after a change. */}
              <input key={spots} id={spotsId} name="spots" type="number" inputMode="numeric" min={1} step={1} defaultValue={spots} {...fieldErrorProps(spotsId, fieldErrorOf(changed, "spots"))} className={FIELD} />
            </div>
            <ActionButton type="submit" variant="quiet" disabled={isChanging}>
              {isChanging ? copy.saving : copy.saveSpots}
            </ActionButton>
          </div>
          <FieldError of={spotsId} message={fieldErrorOf(changed, "spots")} />
          <ActionToast state={changed} />
        </form>
        {canCancel ? (
          <form action={submitCancel} className="grid gap-2">
            <ActionButton type="submit" variant="quiet" disabled={isCancelling} aria-label={copy.cancelFor(name)} className="justify-self-start">
              {isCancelling ? copy.cancelling : copy.cancel}
            </ActionButton>
            <ActionToast state={cancelled} />
          </form>
        ) : null}
      </div>
    </details>
  );
}

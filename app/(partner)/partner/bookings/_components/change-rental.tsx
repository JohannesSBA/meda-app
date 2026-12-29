"use client";

import { useActionState } from "react";
import { RentalFields, type PitchChoice, type RentalStart } from "@/app/(partner)/partner/bookings/_components/rental-fields";
import type { CancelRentalState, RentalFormState } from "@/app/(partner)/partner/bookings/pitch-actions";
import { ActionButton } from "@/components/ui/action-button";
import { submitInPlace } from "@/components/ui/submit-in-place";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";

type ChangeRentalFormProps = { spaces: readonly PitchChoice[]; start: RentalStart; action: (previous: RentalFormState, formData: FormData) => Promise<RentalFormState> };

/** Moves a pitch booking to another time or pitch, or changes what it costs. */
export function ChangeRentalForm({ spaces, start, action }: ChangeRentalFormProps) {
  const copy = PITCH_BOOKING_COPY[useLocale()].screen;
  const [state, formAction, isPending] = useActionState(action, null);
  const typed = state && "values" in state ? state : null;
  return (
    <form action={formAction} onSubmit={submitInPlace(formAction)} className="grid gap-5" noValidate>
      <RentalFields spaces={spaces} start={typed?.values ?? start} errors={typed?.errors ?? {}} />
      <ActionToast state={state} />
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.saving : copy.save}
      </ActionButton>
    </form>
  );
}

/** Cancels it, once they tick the box to say they mean it. */
export function CancelRentalForm({ action }: { action: (previous: CancelRentalState, formData: FormData) => Promise<CancelRentalState> }) {
  const copy = PITCH_BOOKING_COPY[useLocale()].screen;
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3">
      <label className="flex items-start gap-3 text-base">
        <input type="checkbox" name="confirm" value="yes" required className="mt-1 size-5 accent-clay" />
        {copy.cancelConfirm}
      </label>
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.cancelling : copy.cancel}
      </ActionButton>
      <ActionToast state={state} />
    </form>
  );
}

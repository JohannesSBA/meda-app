"use client";

import { useActionState } from "react";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import type { AddBookingState } from "@/app/(partner)/partner/events/[eventId]/actions";
import { GuestField } from "@/app/(partner)/partner/_components/guest-field";
import { ActionButton } from "@/components/ui/action-button";
import { HAND_BOOKING_LIMITS } from "@/lib/bookings/hand-form";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { useLocale } from "@/lib/i18n/locale-context";

type AddBookingFormProps = { action: (previous: AddBookingState, formData: FormData) => Promise<AddBookingState> };

/** Books a guest who called or walked in. Checked again on the server. */
export function AddBookingForm({ action }: AddBookingFormProps) {
  const copy = HAND_BOOKING_COPY[useLocale()];
  const [state, formAction, isPending] = useActionState(action, null);
  const refused = state && "error" in state ? state : null;

  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <p className="max-w-prose text-base text-muted">{copy.addHint}</p>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <GuestField name="name" refused={refused}>
          {(props) => <input type="text" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.nameMax} {...props} />}
        </GuestField>
        <GuestField name="spots" refused={refused} defaultValue="1">
          {(props) => <input type="number" inputMode="numeric" min={1} step={1} {...props} />}
        </GuestField>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <GuestField name="phone" hint={copy.phoneHint} refused={refused}>
          {(props) => <input type="tel" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.phoneMax} {...props} />}
        </GuestField>
        <GuestField name="email" refused={refused}>
          {(props) => <input type="email" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.emailMax} {...props} />}
        </GuestField>
      </div>
      <GuestField name="notes" hint={copy.notesHint} refused={refused}>
        {(props) => <textarea rows={2} maxLength={HAND_BOOKING_LIMITS.notesMax} {...props} />}
      </GuestField>
      <FormStatus state={state} />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.adding : copy.submit}
      </ActionButton>
    </form>
  );
}

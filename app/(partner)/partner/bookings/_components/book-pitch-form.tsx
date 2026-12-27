"use client";

import { useActionState, useState } from "react";
import { GuestField } from "@/app/(partner)/partner/_components/guest-field";
import { RentalField, RentalFields, type PitchChoice, type RentalStart } from "@/app/(partner)/partner/bookings/_components/rental-fields";
import type { RentalFormState } from "@/app/(partner)/partner/bookings/pitch-actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { submitInPlace } from "@/components/ui/submit-in-place";
import { ActionToast } from "@/components/ui/toaster";
import { HAND_BOOKING_LIMITS } from "@/lib/bookings/hand-form";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { DIRECT_PAYMENT_METHODS } from "@/lib/payments/direct-rules";
import { PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";

type BookPitchFormProps = { spaces: readonly PitchChoice[]; start: RentalStart; action: (previous: RentalFormState, formData: FormData) => Promise<RentalFormState> };

/** Books a whole pitch for someone who called or walked in: one form for the time, the guest and what they paid (MED-61). */
export function BookPitchForm({ spaces, start, action }: BookPitchFormProps) {
  const locale = useLocale();
  const copy = PITCH_BOOKING_COPY[locale].form;
  const [state, formAction, isPending] = useActionState(action, null);
  const [method, setMethod] = useState("");
  const typed = state && "values" in state ? state : null;
  const errors = typed?.errors ?? {};
  const guest = typed && { errors: { name: typed.errors.name, phone: typed.errors.phone }, values: { name: typed.values.name, phone: typed.values.phone, spots: "", email: "", notes: "" } };
  return (
    <form action={formAction} onSubmit={submitInPlace(formAction)} className="grid max-w-2xl gap-5" noValidate>
      <RentalFields spaces={spaces} start={typed?.values ?? start} errors={errors} />
      <div className="grid gap-5 sm:grid-cols-2">
        <GuestField name="name" refused={guest}>
          {(props) => <input type="text" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.nameMax} {...props} />}
        </GuestField>
        <GuestField name="phone" hint={HAND_BOOKING_COPY[locale].phoneHint} refused={guest}>
          {(props) => <input type="tel" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.phoneMax} {...props} />}
        </GuestField>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <label htmlFor="rental-method" className={LABEL}>
            {copy.method}
          </label>
          <select id="rental-method" name="method" value={method} onChange={(event) => setMethod(event.target.value)} className={FIELD}>
            <option value="">{copy.notPaid}</option>
            {DIRECT_PAYMENT_METHODS.map((known) => (
              <option key={known} value={known}>
                {DIRECT_PAYMENT_COPY[locale].methods[known]}
              </option>
            ))}
          </select>
        </div>
        {method ? (
          <RentalField name="paid" label={copy.paid} hint={copy.paidHint} errors={errors}>
            {({ className, ...props }) => <input type="text" inputMode="decimal" autoComplete="off" defaultValue={typed?.values.paid} className={`${className} tabular-nums`} {...props} />}
          </RentalField>
        ) : null}
      </div>
      <ActionToast state={state} />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

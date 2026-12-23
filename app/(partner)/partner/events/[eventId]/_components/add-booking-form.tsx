"use client";

import { useActionState, type ReactNode } from "react";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import type { AddBookingState } from "@/app/(partner)/partner/events/[eventId]/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { HAND_BOOKING_LIMITS, type HandBookingField } from "@/lib/bookings/hand-form";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { useLocale } from "@/lib/i18n/locale-context";

type AddBookingFormProps = { action: (previous: AddBookingState, formData: FormData) => Promise<AddBookingState> };

/** Books a guest who called or walked in. Checked again on the server. */
export function AddBookingForm({ action }: AddBookingFormProps) {
  const copy = HAND_BOOKING_COPY[useLocale()];
  const [state, formAction, isPending] = useActionState(action, null);
  const refused = state && "error" in state ? state : null;

  /** A labelled field with its hint and error, tied together for screen readers. */
  const field = (name: HandBookingField, hint: string | undefined, input: (props: { id: string; name: string; defaultValue?: string; className: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode) => {
    const id = `guest-${name}`;
    const invalid = refused?.errors[name];
    return (
      <div className="grid content-start gap-2">
        <label htmlFor={id} className={LABEL}>
          {copy.labels[name]}
        </label>
        {input({
          id,
          name,
          defaultValue: refused?.values[name] ?? (name === "spots" ? "1" : undefined),
          className: FIELD,
          "aria-invalid": invalid,
          "aria-describedby": [hint ? `${id}-hint` : null, invalid ? `${id}-error` : null].filter(Boolean).join(" ") || undefined,
        })}
        {hint ? (
          <p id={`${id}-hint`} className="text-sm text-muted">
            {hint}
          </p>
        ) : null}
        {invalid ? (
          <p id={`${id}-error`} className="text-sm font-medium text-clay">
            {copy.fieldErrors[name]}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <p className="max-w-prose text-base text-muted">{copy.addHint}</p>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_8rem]">
        {field("name", undefined, (props) => (
          <input type="text" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.nameMax} {...props} />
        ))}
        {field("spots", undefined, (props) => (
          <input type="number" inputMode="numeric" min={1} step={1} {...props} />
        ))}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {field("phone", copy.phoneHint, (props) => (
          <input type="tel" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.phoneMax} {...props} />
        ))}
        {field("email", undefined, (props) => (
          <input type="email" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.emailMax} {...props} />
        ))}
      </div>
      {field("notes", copy.notesHint, (props) => (
        <textarea rows={2} maxLength={HAND_BOOKING_LIMITS.notesMax} {...props} />
      ))}
      <FormStatus state={state} />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.adding : copy.submit}
      </ActionButton>
    </form>
  );
}

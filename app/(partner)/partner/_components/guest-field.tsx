"use client";

import type { ReactNode } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import type { HandBookingErrors, HandBookingField, HandBookingValues } from "@/lib/bookings/hand-form";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { useLocale } from "@/lib/i18n/locale-context";

type InputProps = { id: string; name: string; defaultValue?: string; className: string; "aria-invalid"?: true; "aria-describedby"?: string };

type GuestFieldProps = {
  name: HandBookingField;
  hint?: string;
  defaultValue?: string;
  /** What was typed and what was wrong with it, after a refused submit. */
  refused: { errors: HandBookingErrors; values: HandBookingValues } | null;
  children: (props: InputProps) => ReactNode;
};

/** One labelled field about a guest, with its hint and error tied to it for screen readers. */
export function GuestField({ name, hint, defaultValue, refused, children }: GuestFieldProps) {
  const copy = HAND_BOOKING_COPY[useLocale()];
  const id = `guest-${name}`;
  const invalid = refused?.errors[name];
  return (
    <div className="grid content-start gap-2">
      <label htmlFor={id} className={LABEL}>
        {copy.labels[name]}
      </label>
      {children({
        id,
        name,
        defaultValue: refused?.values[name] ?? defaultValue,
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
}

"use client";

import { useState, type ReactNode } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { RENTAL_LIMITS, rentalPrice, type RentalErrors, type RentalValues } from "@/lib/bookings/rental-form";
import type { OrganizationSpaceRow } from "@/lib/db/schema";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { santimToEtb } from "@/lib/events/new-event";
import { formatEtb } from "@/lib/format";
import { useLocale } from "@/lib/i18n/locale-context";
import { PITCH_BOOKING_COPY, rentalFieldError } from "@/lib/pitch-booking-copy";

export type PitchChoice = Pick<OrganizationSpaceRow, "id" | "name" | "hourlyRateSantim">;
export type RentalStart = Pick<RentalValues, "spaceId" | "date" | "time" | "minutes"> & { /** Missing while it should follow the pitch's hourly rate. */ price?: string };

type InputProps = { id: string; name: string; className: string; "aria-invalid"?: boolean; "aria-describedby"?: string };
type RentalFieldProps = { name: Exclude<keyof RentalErrors, "name" | "phone">; label: string; hint?: string; errors: RentalErrors; children: (props: InputProps) => ReactNode };

/** One labelled field, with its hint and error tied to it for screen readers. */
export function RentalField({ name, label, hint, errors, children }: RentalFieldProps) {
  const error = rentalFieldError(errors, name, useLocale());
  const id = `rental-${name}`;
  return (
    <div className="grid content-start gap-2">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children({
        id,
        name,
        className: FIELD,
        ...fieldErrorProps(id, error, hint && `${id}-hint`),
      })}
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      <FieldError of={id} message={error} />
    </div>
  );
}

/** Which pitch, when, for how long and for what price. The price follows the pitch's hourly rate until someone types their own. */
export function RentalFields({ spaces, start, errors }: { spaces: readonly PitchChoice[]; start: RentalStart; errors: RentalErrors }) {
  const locale = useLocale();
  const copy = PITCH_BOOKING_COPY[locale].form;
  const [spaceId, setSpaceId] = useState(start.spaceId);
  const [minutes, setMinutes] = useState(start.minutes);
  const [typedPrice, setTypedPrice] = useState(start.price ?? null);
  const rate = spaces.find(({ id }) => id === spaceId)?.hourlyRateSantim ?? null;
  const suggested = rentalPrice(rate, Number(minutes));
  const price = typedPrice ?? (suggested === null ? "" : santimToEtb(suggested));
  return (
    <>
      <RentalField name="spaceId" label={copy.pitch} errors={errors}>
        {(props) => (
          <select value={spaceId} onChange={(event) => setSpaceId(event.target.value)} {...props}>
            {spaces.some(({ id }) => id === spaceId) ? null : <option value={spaceId}>{copy.choosePitch}</option>}
            {spaces.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
      </RentalField>
      <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3">
        <div className="max-sm:col-span-2">
          <RentalField name="date" label={copy.date} errors={errors}>
            {(props) => <input type="date" defaultValue={start.date} {...props} />}
          </RentalField>
        </div>
        <RentalField name="time" label={copy.time} errors={errors}>
          {({ className, ...props }) => <input type="time" step={900} defaultValue={start.time} className={`${className} tabular-nums`} {...props} />}
        </RentalField>
        <RentalField name="minutes" label={copy.minutes} errors={errors}>
          {(props) => (
            <select value={minutes} onChange={(event) => setMinutes(event.target.value)} {...props}>
              {RENTAL_LIMITS.minutes.map((length) => (
                <option key={length} value={length}>
                  {EVENT_FORM_COPY[locale].duration(length)}
                </option>
              ))}
            </select>
          )}
        </RentalField>
      </div>
      <RentalField name="price" label={copy.price} hint={rate === null ? copy.noRate : copy.priceHint(formatEtb(rate, locale))} errors={errors}>
        {({ className, ...props }) => (
          <input type="text" inputMode="decimal" autoComplete="off" value={price} onChange={(event) => setTypedPrice(event.target.value)} className={`${className} tabular-nums sm:max-w-60`} {...props} />
        )}
      </RentalField>
    </>
  );
}

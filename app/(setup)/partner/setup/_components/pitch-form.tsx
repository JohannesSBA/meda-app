"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { RateField, WeekHours } from "@/app/(partner)/partner/settings/pitches/[spaceId]/_components/setup-fields";
import { savePitchAction } from "@/app/(setup)/partner/setup/pitch-actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { TEXT_LINK } from "@/components/ui/link-styles";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { SPACE_LIMITS } from "@/lib/organizations/space-rules";
import { everyDay, isSameEveryDay, WEEKDAYS, type SetupValues } from "@/lib/organizations/space-setup-rules";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";
import { partnerSetupPath } from "@/lib/routes";
import { fieldErrorOf } from "@/lib/toasts/queue";

type PitchFormProps = {
  /** Null for a new pitch. */
  spaceId: string | null;
  start: SetupValues & { name: string };
  canCancel: boolean;
};

/** A pitch's name, price and hours on one screen. It asks for one set of hours, which can be set apart by day. */
export function PitchForm({ spaceId, start, canCancel }: PitchFormProps) {
  const locale = useLocale();
  const copy = PARTNER_SETUP_COPY[locale].pitches;
  const { setup, errors: say } = SPACE_SETUP_COPY[locale];
  const [state, formAction, isPending] = useActionState(savePitchAction.bind(null, spaceId), null);
  // Held here, so a refused submit keeps everything as typed.
  const [name, setName] = useState(start.name);
  const [rate, setRate] = useState(start.rate);
  const [hours, setHours] = useState(start.hours);
  const [isSplit, setIsSplit] = useState(!isSameEveryDay(start.hours));
  const nameError = fieldErrorOf(state, "name");
  const problem = state?.hours?.[1];

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <div className="grid gap-2">
        <label htmlFor="pitch-name" className={LABEL}>
          {copy.name.label}
        </label>
        <input id="pitch-name" name="name" type="text" autoComplete="off" maxLength={SPACE_LIMITS.nameMax} value={name} onChange={(event) => setName(event.target.value)} {...fieldErrorProps("pitch-name", nameError, "pitch-name-hint")} className={FIELD} />
        <p id="pitch-name-hint" className="text-sm text-muted">
          {copy.name.hint}
        </p>
        <FieldError of="pitch-name" message={nameError} />
      </div>
      <RateField value={rate} onChange={setRate} error={fieldErrorOf(state, "rate")} />
      <fieldset className="grid gap-3">
        <legend className={`${LABEL} mb-1`}>{isSplit ? setup.hoursTitle : copy.everyDay}</legend>
        {isSplit ? (
          <>
            <p className="max-w-prose text-sm text-muted">{setup.hoursHint}</p>
            <WeekHours hours={hours} onChange={setHours} problems={state?.hours} />
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              {(["opens", "closes"] as const).map((which) => (
                <label key={which} className="grid gap-1 text-sm text-muted">
                  {setup[which]}
                  <input
                    type="time"
                    step={900}
                    name={`${which}-1`}
                    value={hours[1][which]}
                    onChange={(event) => setHours(everyDay({ ...hours[1], [which]: event.target.value }))}
                    {...fieldErrorProps("pitch-hours", problem ? say[problem] : null)}
                    className={`${FIELD} tabular-nums`}
                  />
                </label>
              ))}
            </div>
            {WEEKDAYS.slice(1).flatMap((weekday) => (["opens", "closes"] as const).map((which) => <input key={`${which}-${weekday}`} type="hidden" name={`${which}-${weekday}`} value={hours[1][which]} />))}
            <FieldError of="pitch-hours" message={problem ? say[problem] : null} />
          </>
        )}
        <button
          type="button"
          onClick={() => {
            if (isSplit) setHours(everyDay(hours[1]));
            setIsSplit(!isSplit);
          }}
          className={`${TEXT_LINK} min-h-11 justify-self-start text-base`}
        >
          {isSplit ? copy.unsplit : copy.split}
        </button>
      </fieldset>
      <ActionToast state={state} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <ActionButton type="submit" disabled={isPending}>
          {isPending ? copy.saving : spaceId ? copy.save : copy.add}
        </ActionButton>
        {canCancel ? (
          <Link href={partnerSetupPath("pitches")} className={`${TEXT_LINK} inline-flex min-h-11 items-center`}>
            {copy.cancel}
          </Link>
        ) : null}
      </div>
    </form>
  );
}

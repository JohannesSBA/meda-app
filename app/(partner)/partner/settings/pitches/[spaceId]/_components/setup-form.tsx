"use client";

import { useActionState, useState } from "react";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import { saveSetupAction } from "@/app/(partner)/partner/settings/setup-actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { weekdayName } from "@/lib/format";
import { useLocale } from "@/lib/i18n/locale-context";
import { WEEKDAYS, type SetupValues, type TypedHours, type Weekday } from "@/lib/organizations/space-setup-rules";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";

const ERROR = "text-sm font-medium text-clay";

/** A pitch's price for an hour, and when it's open each day of the week. */
export function SetupForm({ spaceId, saved }: { spaceId: string; saved: SetupValues }) {
  const locale = useLocale();
  const { setup: copy, errors: say } = SPACE_SETUP_COPY[locale];
  const [state, formAction, isPending] = useActionState(saveSetupAction.bind(null, spaceId), null);
  const [rate, setRate] = useState(saved.rate);
  // Held here, so Monday's hours can be copied and a refused submit keeps every time as typed.
  const [hours, setHours] = useState<TypedHours>(saved.hours);
  const errors = state && "errors" in state ? state.errors : undefined;
  const change = (weekday: Weekday, times: Partial<TypedHours[Weekday]>) => setHours((now) => ({ ...now, [weekday]: { ...now[weekday], ...times } }));

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <div className="grid gap-2">
        <label htmlFor="rate" className={LABEL}>
          {copy.rate.label}
        </label>
        <input id="rate" name="rate" type="text" inputMode="decimal" autoComplete="off" value={rate} onChange={(event) => setRate(event.target.value)} aria-invalid={errors?.rate ? true : undefined} aria-describedby={errors?.rate ? "rate-hint rate-error" : "rate-hint"} className={`${FIELD} tabular-nums sm:max-w-60`} />
        <p id="rate-hint" className="max-w-prose text-sm text-muted">
          {copy.rate.hint}
        </p>
        {errors?.rate ? (
          <p id="rate-error" className={ERROR}>
            {say.rate}
          </p>
        ) : null}
      </div>
      <fieldset className="grid gap-3" aria-describedby="hours-hint">
        <legend className={`${LABEL} mb-1`}>{copy.hoursTitle}</legend>
        <p id="hours-hint" className="max-w-prose text-sm text-muted">
          {copy.hoursHint}
        </p>
        <ul className="divide-y divide-rule border-y border-rule">
          {WEEKDAYS.map((weekday) => {
            const day = weekdayName(weekday, locale);
            const problem = errors?.hours[weekday];
            return (
              <li key={weekday} className="grid gap-2 py-3 sm:grid-cols-[8rem_1fr] sm:items-center">
                <p className="text-base font-medium">{day}</p>
                <div className="grid grid-cols-2 gap-3">
                  {(["opens", "closes"] as const).map((which) => (
                    <label key={which} className="grid gap-1 text-sm text-muted">
                      {copy[which]}
                      <input
                        name={`${which}-${weekday}`}
                        type="time"
                        step={900}
                        value={hours[weekday][which]}
                        onChange={(event) => change(weekday, { [which]: event.target.value })}
                        aria-label={copy.dayTime(day, copy[which])}
                        aria-invalid={problem ? true : undefined}
                        aria-describedby={problem ? `hours-${weekday}-error` : undefined}
                        className={`${FIELD} tabular-nums`}
                      />
                    </label>
                  ))}
                </div>
                {problem ? (
                  <p id={`hours-${weekday}-error`} className={`${ERROR} sm:col-start-2`}>
                    {say[problem]}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => setHours(Object.fromEntries(WEEKDAYS.map((weekday) => [weekday, hours[1]])) as TypedHours)}
          className="min-h-11 justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {copy.copyMonday}
        </button>
      </fieldset>
      <FormStatus state={state} />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

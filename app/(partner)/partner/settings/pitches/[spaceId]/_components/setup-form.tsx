"use client";

import { useActionState, useState } from "react";
import { RateField, WeekHours } from "@/app/(partner)/partner/settings/pitches/[spaceId]/_components/setup-fields";
import { saveSetupAction } from "@/app/(partner)/partner/settings/setup-actions";
import { LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { everyDay, type SetupValues, type TypedHours } from "@/lib/organizations/space-setup-rules";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";

/** A pitch's price for an hour, and when it's open each day of the week. */
export function SetupForm({ spaceId, saved }: { spaceId: string; saved: SetupValues }) {
  const locale = useLocale();
  const { setup: copy, errors: say } = SPACE_SETUP_COPY[locale];
  const [state, formAction, isPending] = useActionState(saveSetupAction.bind(null, spaceId), null);
  const [rate, setRate] = useState(saved.rate);
  // Held here, so Monday's hours can be copied and a refused submit keeps every time as typed.
  const [hours, setHours] = useState<TypedHours>(saved.hours);
  const errors = state && "errors" in state ? state.errors : undefined;
  const rateError = errors?.rate ? say.rate : null;

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <RateField value={rate} onChange={setRate} error={rateError} />
      <fieldset className="grid gap-3" aria-describedby="hours-hint">
        <legend className={`${LABEL} mb-1`}>{copy.hoursTitle}</legend>
        <p id="hours-hint" className="max-w-prose text-sm text-muted">
          {copy.hoursHint}
        </p>
        <WeekHours hours={hours} onChange={setHours} problems={errors?.hours} />
        <button
          type="button"
          onClick={() => setHours(everyDay(hours[1]))}
          className="min-h-11 justify-self-start rounded-sm text-base font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {copy.copyMonday}
        </button>
      </fieldset>
      <ActionToast state={state} />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { leaveSetupStepAction, saveOffersAction } from "@/app/(setup)/partner/setup/actions";
import { StepButton } from "@/app/(setup)/partner/setup/_components/step-button";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_OFFERS, type PartnerOffer } from "@/lib/organizations/setup-rules";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";

const FORM_ID = "setup-offers";

/** The first step's question, which decides the others: what the partner does. */
export function OffersForm({ offers }: { offers: PartnerOffer | null }) {
  const copy = PARTNER_SETUP_COPY[useLocale()];
  const [state, formAction, isPending] = useActionState(saveOffersAction, null);
  const error = fieldErrorOf(state, "offers");
  return (
    <div className="grid gap-8">
      <form id={FORM_ID} action={formAction}>
        <fieldset aria-describedby={error ? `${FORM_ID}-error` : undefined} className="grid gap-3">
          <legend className="pb-3 text-xl font-semibold">{copy.welcome.question}</legend>
          {PARTNER_OFFERS.map((offer) => (
            <label
              key={offer}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-rule p-4 transition-colors hover:bg-ink/6 has-checked:border-clay has-checked:bg-clay/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
            >
              <input type="radio" name="offers" value={offer} defaultChecked={offer === offers} aria-describedby={`${FORM_ID}-${offer}`} className="mt-1 size-5 shrink-0 accent-clay outline-none" />
              <span className="grid gap-0.5">
                <span className="text-lg font-semibold">{copy.welcome.offers[offer].label}</span>
                <span id={`${FORM_ID}-${offer}`} className="text-base text-muted">
                  {copy.welcome.offers[offer].hint}
                </span>
              </span>
            </label>
          ))}
          <FieldError of={FORM_ID} message={error} />
        </fieldset>
        <ActionToast state={state} />
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <ActionButton type="submit" form={FORM_ID} disabled={isPending}>
          {isPending ? copy.saving : copy.next}
        </ActionButton>
        {offers ? null : <StepButton action={leaveSetupStepAction.bind(null, "welcome")} label={copy.skip} look="quiet" />}
      </div>
    </div>
  );
}

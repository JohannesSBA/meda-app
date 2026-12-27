"use client";

import { useActionState } from "react";
import { addPitchLikeAction } from "@/app/(setup)/partner/setup/pitch-actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { SPACE_LIMITS } from "@/lib/organizations/space-rules";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";

/** Names one more pitch with the price and hours of one already added. */
export function PitchLikeForm({ spaceId }: { spaceId: string }) {
  const { name, like } = PARTNER_SETUP_COPY[useLocale()].pitches;
  const [state, formAction, isPending] = useActionState(addPitchLikeAction.bind(null, spaceId), null);
  const error = fieldErrorOf(state, "name");
  return (
    <form action={formAction} className="grid gap-2" noValidate>
      <label htmlFor="like-name" className={LABEL}>
        {name.label}
      </label>
      <div className="flex flex-wrap gap-3">
        <input id="like-name" name="name" type="text" autoComplete="off" maxLength={SPACE_LIMITS.nameMax} defaultValue={state && "error" in state ? state.name : ""} {...fieldErrorProps("like-name", error)} className={`${FIELD} min-w-0 flex-1 basis-48`} />
        <ActionButton type="submit" variant="quiet" disabled={isPending}>
          {isPending ? like.pending : like.submit}
        </ActionButton>
      </div>
      <FieldError of="like-name" message={error} />
      <ActionToast state={state} />
    </form>
  );
}

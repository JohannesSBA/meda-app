"use client";

import { useActionState } from "react";
import type { AcceptInviteState } from "@/app/(app)/partner-invite/[code]/actions";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_INVITE_COPY } from "@/lib/partner-invite-copy";

/** One button. A POST, so a link preview or prefetch can never accept for anyone. */
export function AcceptInviteForm({ action }: { action: (previous: AcceptInviteState, formData: FormData) => Promise<AcceptInviteState> }) {
  const copy = PARTNER_INVITE_COPY[useLocale()];
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3">
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.accepting : copy.accept}
      </ActionButton>
      {state ? (
        <p role="alert" className="text-base font-medium text-clay">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

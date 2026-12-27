"use client";

import { useActionState } from "react";
import { resendVerificationCodeAction } from "@/app/auth/actions";
import { ActionButton } from "@/components/ui/action-button";
import { ActionToast } from "@/components/ui/toaster";
import { AUTH_COPY } from "@/lib/auth/copy";
import { useLocale } from "@/lib/i18n/locale-context";

/** "Send a new code" for when the first one expired or never arrived. */
export function ResendCodeForm() {
  const copy = AUTH_COPY[useLocale()].verifyEmail;
  const [state, formAction, isPending] = useActionState(resendVerificationCodeAction, null);

  return (
    <form action={formAction} className="grid gap-3">
      <ActionButton type="submit" variant="quiet" disabled={isPending}>
        {isPending ? copy.resending : copy.resend}
      </ActionButton>
      <ActionToast state={state} />
    </form>
  );
}

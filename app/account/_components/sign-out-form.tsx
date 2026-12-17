"use client";

import { useActionState } from "react";
import { signOutAction } from "@/app/auth/actions";
import { ActionButton } from "@/components/ui/action-button";
import { AUTH_COPY } from "@/lib/auth/copy";

/** Sign-out button that shows an error instead of pretending to sign out when it fails. */
export function SignOutForm() {
  const [state, formAction, isPending] = useActionState(signOutAction, null);

  return (
    <form action={formAction} className="grid gap-3">
      <ActionButton type="submit" variant="quiet" disabled={isPending}>
        {AUTH_COPY.account.signOut}
      </ActionButton>
      {state && (
        <p role="alert" className="text-base text-clay">
          {state.error}
        </p>
      )}
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { signOutAction } from "@/app/auth/actions";
import { ActionToast } from "@/components/ui/toaster";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { forgetSaved } from "@/lib/tickets/door-store";

/** Logs the person out, and forgets the tickets and guest lists kept on this device. */
export function SignOutForm({ className, buttonClassName }: { className?: string; buttonClassName: string }) {
  const copy = DASHBOARD_COPY[useLocale()].menu;
  const [state, signOut, isSigningOut] = useActionState(signOutAction, null);
  return (
    <form action={signOut} onSubmit={forgetSaved} className={className}>
      <button type="submit" disabled={isSigningOut} className={`${buttonClassName} disabled:cursor-wait disabled:opacity-70`}>
        {isSigningOut ? copy.signingOut : copy.signOut}
      </button>
      <ActionToast state={state} />
    </form>
  );
}

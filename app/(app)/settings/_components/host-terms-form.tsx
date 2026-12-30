"use client";

import { useActionState } from "react";
import type { SettingsFormState } from "@/app/(app)/settings/actions";
import { ActionToast } from "@/components/ui/toaster";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { SETTINGS_COPY } from "@/lib/settings-copy";

/** The button a host presses to accept Meda's host terms before their first paid event (issue #87). */
export function HostTermsForm({ action }: { action: (previous: SettingsFormState) => Promise<SettingsFormState> }) {
  const copy = SETTINGS_COPY[useLocale()].hostTerms;
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3">
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.accept}
      </ActionButton>
      <ActionToast state={state} />
    </form>
  );
}

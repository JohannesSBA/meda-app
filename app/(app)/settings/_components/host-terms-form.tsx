"use client";

import { useActionState } from "react";
import type { SettingsFormState } from "@/app/(app)/settings/actions";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { SETTINGS_COPY } from "@/lib/settings-copy";

/** The button a host presses to accept Meda's host terms before their first paid event (issue #87). */
export function HostTermsForm({ action }: { action: (previous: SettingsFormState) => Promise<SettingsFormState> }) {
  const copy = SETTINGS_COPY[useLocale()].hostTerms;
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3">
      <ActionButton type="submit" disabled={isPending} className="justify-self-start" aria-describedby={state && "error" in state ? "host-terms-error" : undefined}>
        {isPending ? copy.pending : copy.accept}
      </ActionButton>
      <FormStatus state={state} errorId="host-terms-error" />
    </form>
  );
}

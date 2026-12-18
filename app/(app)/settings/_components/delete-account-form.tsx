"use client";

import { useActionState } from "react";
import type { SettingsFormState } from "@/app/(app)/settings/actions";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { useLocale } from "@/lib/i18n/locale-context";

type DeleteAccountFormProps = {
  action: (previous: SettingsFormState, formData: FormData) => Promise<SettingsFormState>;
};

/** Needs the password and a ticked box, so an account is never deleted by a stray tap. */
export function DeleteAccountForm({ action }: DeleteAccountFormProps) {
  const copy = SETTINGS_COPY[useLocale()].delete;
  const [state, formAction, isPending] = useActionState(action, null);

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <label htmlFor="delete-password" className={LABEL}>
          {copy.password}
        </label>
        <input id="delete-password" name="password" type="password" autoComplete="current-password" required className={FIELD} />
      </div>
      <label className="flex items-start gap-3 text-base">
        <input type="checkbox" name="confirm" value="yes" required className="mt-1 size-5 shrink-0 accent-clay" />
        {copy.confirm}
      </label>
      <FormStatus state={state} errorId="delete-error" />
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

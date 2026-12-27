"use client";

import { useActionState } from "react";
import type { SettingsFormState } from "@/app/(app)/settings/actions";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { fieldErrorOf } from "@/lib/toasts/queue";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/forms";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { useLocale } from "@/lib/i18n/locale-context";

type PasswordFormProps = {
  /** Longer for admins and people in a partner (lib/auth/password-rules.ts). */
  minLength?: number;
  action: (previous: SettingsFormState, formData: FormData) => Promise<SettingsFormState>;
};

/** Current and new password. The fields empty after every submit, so a password never lingers on screen. */
export function PasswordForm({ action, minLength = PASSWORD_MIN_LENGTH }: PasswordFormProps) {
  const copy = SETTINGS_COPY[useLocale()].password;
  const [state, formAction, isPending] = useActionState(action, null);

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <label htmlFor="current-password" className={LABEL}>
          {copy.current}
        </label>
        <input
          id="current-password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          {...fieldErrorProps("current-password", fieldErrorOf(state, "currentPassword"))}
          className={FIELD}
        />
        <FieldError of="current-password" message={fieldErrorOf(state, "currentPassword")} />
      </div>
      <div className="grid gap-2">
        <label htmlFor="new-password" className={LABEL}>
          {copy.next}
        </label>
        <input
          id="new-password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={minLength}
          maxLength={PASSWORD_MAX_LENGTH}
          {...fieldErrorProps("new-password", fieldErrorOf(state, "newPassword"), "new-password-hint")}
          className={FIELD}
        />
        <p id="new-password-hint" className="text-sm text-muted">
          {copy.hint(minLength)}
        </p>
        <FieldError of="new-password" message={fieldErrorOf(state, "newPassword")} />
      </div>
      <ActionToast state={state} />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

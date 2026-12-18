"use client";

import { useActionState } from "react";
import { ERROR_BOX, FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { AUTH_COPY } from "@/lib/auth/copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { CODE_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, type AuthFormState } from "@/lib/auth/forms";

type CodeFormProps = {
  action: (previous: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  submitLabel: string;
  pendingLabel: string;
  /** Also ask for a new password (password reset). */
  withNewPassword?: boolean;
};

/** Form for the 6-digit code Neon Auth emails, optionally with a new password. */
export function CodeForm({ action, submitLabel, pendingLabel, withNewPassword = false }: CodeFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const fields = AUTH_COPY[useLocale()].fields;

  return (
    <form action={formAction} className="grid gap-5" aria-describedby={state ? "code-error" : undefined} noValidate>
      <div className="grid gap-2">
        <label htmlFor="code" className={LABEL}>
          {fields.code}
        </label>
        <input
          id="code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern={`\\d{${CODE_LENGTH}}`}
          maxLength={CODE_LENGTH + 3}
          required
          className={`${FIELD} font-medium tracking-[0.3em] tabular-nums`}
        />
      </div>

      {withNewPassword && (
        <div className="grid gap-2">
          <label htmlFor="password" className={LABEL}>
            {fields.newPassword}
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
            aria-describedby="password-hint"
            className={FIELD}
          />
          <p id="password-hint" className="text-sm text-muted">
            {fields.passwordHint}
          </p>
        </div>
      )}

      {state && (
        <p id="code-error" role="alert" className={ERROR_BOX}>
          {state.error}
        </p>
      )}

      <ActionButton type="submit" disabled={isPending} className="w-full">
        {isPending ? pendingLabel : submitLabel}
      </ActionButton>
    </form>
  );
}

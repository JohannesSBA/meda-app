"use client";

import { useActionState } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { PasswordInput } from "@/components/ui/password-input";
import { fieldErrorOf } from "@/lib/toasts/queue";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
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

/** Form for the 6-digit code Meda emails, optionally with a new password. */
export function CodeForm({ action, submitLabel, pendingLabel, withNewPassword = false }: CodeFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const fields = AUTH_COPY[useLocale()].fields;

  return (
    <form action={formAction} className="grid gap-5" noValidate>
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
          {...fieldErrorProps("code", fieldErrorOf(state, "code"))}
          className={`${FIELD} font-medium tracking-[0.3em] tabular-nums`}
        />
        <FieldError of="code" message={fieldErrorOf(state, "code")} />
      </div>

      {withNewPassword && (
        <div className="grid gap-2">
          <label htmlFor="password" className={LABEL}>
            {fields.newPassword}
          </label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
            {...fieldErrorProps("password", fieldErrorOf(state, "password"), "password-hint")}
          />
          <p id="password-hint" className="text-sm text-muted">
            {fields.passwordHint}
          </p>
          <FieldError of="password" message={fieldErrorOf(state, "password")} />
        </div>
      )}

      <ActionToast state={state} />

      <ActionButton type="submit" disabled={isPending} className="w-full">
        {isPending ? pendingLabel : submitLabel}
      </ActionButton>
    </form>
  );
}

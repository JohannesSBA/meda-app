"use client";

import { useActionState } from "react";
import { ERROR_BOX, FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ReturnPathField } from "@/app/auth/_components/return-path";
import { ActionButton } from "@/components/ui/action-button";
import { AUTH_COPY } from "@/lib/auth/copy";
import { useLocale } from "@/lib/i18n/locale-context";
import type { AuthFormState } from "@/lib/auth/forms";

type EmailFormProps = {
  action: (previous: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  submitLabel: string;
  pendingLabel: string;
};

/** A form that asks only for an email address, e.g. to start a password reset. */
export function EmailForm({ action, submitLabel, pendingLabel }: EmailFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const locale = useLocale();

  return (
    <form action={formAction} className="grid gap-5" aria-describedby={state ? "email-error" : undefined} noValidate>
      <ReturnPathField />
      <div className="grid gap-2">
        <label htmlFor="email" className={LABEL}>
          {AUTH_COPY[locale].fields.email}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          defaultValue={state?.values.email}
          className={FIELD}
        />
      </div>
      {state && (
        <p id="email-error" role="alert" className={ERROR_BOX}>
          {state.error}
        </p>
      )}
      <ActionButton type="submit" disabled={isPending} className="w-full">
        {isPending ? pendingLabel : submitLabel}
      </ActionButton>
    </form>
  );
}

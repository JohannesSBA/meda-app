"use client";

import { useActionState } from "react";
import { ERROR_BOX, FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ReturnPathField } from "@/app/auth/_components/return-path";
import { ActionButton } from "@/components/ui/action-button";
import { AUTH_COPY } from "@/lib/auth/copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, type AuthFormState } from "@/lib/auth/forms";

type AuthFormProps = {
  mode: "sign-in" | "sign-up";
  action: (previous: AuthFormState, formData: FormData) => Promise<AuthFormState>;
};

/** Email-and-password form for signing in or creating an account. */
export function AuthForm({ mode, action }: AuthFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const words = AUTH_COPY[useLocale()];
  const copy = mode === "sign-in" ? words.signIn : words.signUp;
  const fields = words.fields;
  const errorId = `${mode}-error`;

  return (
    <form action={formAction} className="grid gap-5" aria-describedby={state ? errorId : undefined} noValidate>
      <ReturnPathField />
      {mode === "sign-up" && (
        <div className="grid gap-2">
          <label htmlFor="name" className={LABEL}>
            {fields.name}
          </label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            required
            defaultValue={state?.values.name}
            className={FIELD}
          />
        </div>
      )}

      <div className="grid gap-2">
        <label htmlFor="email" className={LABEL}>
          {fields.email}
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

      <div className="grid gap-2">
        <label htmlFor="password" className={LABEL}>
          {fields.password}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          required
          minLength={mode === "sign-up" ? PASSWORD_MIN_LENGTH : undefined}
          maxLength={PASSWORD_MAX_LENGTH}
          aria-describedby={mode === "sign-up" ? "password-hint" : undefined}
          className={FIELD}
        />
        {mode === "sign-up" && (
          <p id="password-hint" className="text-sm text-muted">
            {fields.passwordHint}
          </p>
        )}
      </div>

      {state && (
        <p id={errorId} role="alert" className={ERROR_BOX}>
          {state.error}
        </p>
      )}

      <ActionButton type="submit" disabled={isPending} className="w-full">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

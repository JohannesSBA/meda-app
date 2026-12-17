"use client";

import { useActionState } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { AUTH_COPY } from "@/lib/auth/copy";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, type AuthFormState } from "@/lib/auth/forms";

type AuthFormProps = {
  mode: "sign-in" | "sign-up";
  action: (previous: AuthFormState, formData: FormData) => Promise<AuthFormState>;
};

const FIELD =
  "min-h-12 w-full rounded-lg border border-rule bg-paper px-4 py-3 text-base text-ink placeholder:text-muted focus-visible:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const LABEL = "text-base font-medium";

/** Email-and-password form for signing in or creating an account. */
export function AuthForm({ mode, action }: AuthFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const copy = mode === "sign-in" ? AUTH_COPY.signIn : AUTH_COPY.signUp;
  const fields = AUTH_COPY.fields;
  const errorId = `${mode}-error`;

  return (
    <form action={formAction} className="grid gap-5" aria-describedby={state ? errorId : undefined} noValidate>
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
        <p id={errorId} role="alert" className="rounded-lg border border-clay px-4 py-3 text-base text-clay">
          {state.error}
        </p>
      )}

      <ActionButton type="submit" disabled={isPending} className="w-full">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

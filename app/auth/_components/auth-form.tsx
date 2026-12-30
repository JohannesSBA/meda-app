"use client";

import { useActionState, type ReactNode } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ReturnPathField } from "@/app/auth/_components/return-path";
import { ActionButton } from "@/components/ui/action-button";
import { PasswordInput } from "@/components/ui/password-input";
import { fieldErrorOf } from "@/lib/toasts/queue";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { AUTH_COPY } from "@/lib/auth/copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, type AuthFormState } from "@/lib/auth/forms";

type AuthFormProps = {
  mode: "sign-in" | "sign-up";
  /** The address an invite was sent to, already filled in. */
  invitedEmail?: { address: string; hint: string };
  /** Under the password when signing in: the way back for someone who forgot it. */
  forgotLink?: ReactNode;
  action: (previous: AuthFormState, formData: FormData) => Promise<AuthFormState>;
};

/** Email-and-password form for signing in or creating an account. */
export function AuthForm({ mode, invitedEmail, forgotLink, action }: AuthFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const words = AUTH_COPY[useLocale()];
  const copy = mode === "sign-in" ? words.signIn : words.signUp;
  const fields = words.fields;

  return (
    <form action={formAction} className="grid gap-5" noValidate>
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
            {...fieldErrorProps("name", fieldErrorOf(state, "name"))}
            className={FIELD}
          />
          <FieldError of="name" message={fieldErrorOf(state, "name")} />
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
          defaultValue={state?.values.email ?? invitedEmail?.address}
          {...fieldErrorProps("email", fieldErrorOf(state, "email"), invitedEmail ? "email-hint" : undefined)}
          className={FIELD}
        />
        {invitedEmail ? (
          <p id="email-hint" className="text-sm text-muted">
            {invitedEmail.hint}
          </p>
        ) : null}
        <FieldError of="email" message={fieldErrorOf(state, "email")} />
      </div>

      <div className="grid gap-2">
        <label htmlFor="password" className={LABEL}>
          {fields.password}
        </label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          required
          minLength={mode === "sign-up" ? PASSWORD_MIN_LENGTH : undefined}
          maxLength={PASSWORD_MAX_LENGTH}
          {...fieldErrorProps("password", fieldErrorOf(state, "password"), mode === "sign-up" ? "password-hint" : undefined)}
        />
        {mode === "sign-up" && (
          <p id="password-hint" className="text-sm text-muted">
            {fields.passwordHint}
          </p>
        )}
        <FieldError of="password" message={fieldErrorOf(state, "password")} />
        {forgotLink ? <p>{forgotLink}</p> : null}
      </div>

      <ActionToast state={state} />

      <ActionButton type="submit" disabled={isPending} className="w-full">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import type { AuthFormState } from "@/lib/auth/forms";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { fieldErrorOf } from "@/lib/toasts/queue";

/** Takes the 6-digit code from the person's app, or a backup code. */
export function SecondStepForm({ action }: { action: (previous: AuthFormState, formData: FormData) => Promise<AuthFormState> }) {
  const [state, formAction, isPending] = useActionState(action, null);
  const copy = SECOND_STEP_COPY[useLocale()].challenge;
  const codeError = fieldErrorOf(state, "code");
  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <label htmlFor="code" className={LABEL}>
          {copy.code}
        </label>
        <input
          id="code"
          name="code"
          type="text"
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          required
          {...fieldErrorProps("code", codeError, "code-hint")}
          className={`${FIELD} font-medium tracking-[0.15em] tabular-nums`}
        />
        <p id="code-hint" className="text-base text-muted">
          {copy.hint}
        </p>
        <FieldError of="code" message={codeError} />
      </div>
      <ActionToast state={state} />
      <ActionButton type="submit" disabled={isPending} className="w-full">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

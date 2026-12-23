"use client";

import { useActionState } from "react";
import { confirmPasswordAction } from "@/app/(app)/admin/confirm-password-action";
import { ERROR_BOX, FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { ADMIN_PASSWORD_COPY } from "@/lib/admin-password-copy";
import { useLocale } from "@/lib/i18n/locale-context";

type ConfirmPasswordFormProps = {
  /** False while a password typed earlier still counts: then nothing is asked. */
  needed: boolean;
  /** An action was just refused because the password wasn't typed recently. */
  asked: boolean;
  minutes: number;
  /** The screen is already saying how an action went, so an older "confirmed" would only be in the way. */
  hasNotice: boolean;
};

/** Asks an admin for their password before the steps on this screen that need it (MED-45). */
export function ConfirmPasswordForm({ needed, asked, minutes, hasNotice }: ConfirmPasswordFormProps) {
  const copy = ADMIN_PASSWORD_COPY[useLocale()];
  const [state, formAction, isPending] = useActionState(confirmPasswordAction, null);
  const error = state && "error" in state ? state.error : asked && !state ? copy.asked : null;

  if (!needed) {
    return (
      <p role="status" className="text-base empty:hidden">
        {!hasNotice && state && "confirmed" in state ? copy.confirmed : null}
      </p>
    );
  }
  return (
    <section aria-labelledby="confirm-password-title" className="grid max-w-xl gap-4 rounded-lg border border-rule bg-paper p-4 md:p-6">
      <div className="grid gap-1">
        <h2 id="confirm-password-title" className="text-xl font-semibold">
          {copy.title}
        </h2>
        <p className="text-base text-muted">{copy.body(minutes)}</p>
      </div>
      <form action={formAction} className="grid gap-4" noValidate>
        <div className="grid gap-2">
          <label htmlFor="admin-password" className={LABEL}>
            {copy.password}
          </label>
          <input id="admin-password" name="password" type="password" autoComplete="current-password" required className={FIELD} />
        </div>
        {error ? (
          <p role="alert" className={ERROR_BOX}>
            {error}
          </p>
        ) : null}
        <ActionButton type="submit" disabled={isPending} className="justify-self-start">
          {isPending ? copy.pending : copy.submit}
        </ActionButton>
      </form>
    </section>
  );
}

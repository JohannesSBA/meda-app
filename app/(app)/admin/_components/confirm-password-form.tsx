"use client";

import { useActionState } from "react";
import { confirmPasswordAction } from "@/app/(app)/admin/confirm-password-action";
import { LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { LeadCard } from "@/components/ui/lead-card";
import { PasswordInput } from "@/components/ui/password-input";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { ADMIN_PASSWORD_COPY } from "@/lib/admin-password-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { fieldErrorOf, toastFromState } from "@/lib/toasts/queue";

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
  // A failed try is a toast (issue #102); why the screen is asking stays beside the field until then.
  const toast = (
    <ActionToast
      state={state}
      read={(result) => (result && "error" in result ? toastFromState(result) : result && !hasNotice ? { kind: "success", text: copy.confirmed } : null)}
    />
  );

  // The toast keeps one place in the tree, so it survives the form going away when it worked.
  return (
    <>
      {toast}
      {needed ? <PasswordSection copy={copy} minutes={minutes} asked={asked && !state} error={fieldErrorOf(state, "password")} formAction={formAction} isPending={isPending} /> : null}
    </>
  );
}

function PasswordSection({
  copy,
  minutes,
  asked,
  error,
  formAction,
  isPending,
}: {
  copy: (typeof ADMIN_PASSWORD_COPY)["en"];
  minutes: number;
  asked: boolean;
  error: string | null;
  formAction: (formData: FormData) => void;
  isPending: boolean;
}) {
  return (
    <LeadCard labelledBy="confirm-password-title">
      <div className="grid gap-1">
        <h2 id="confirm-password-title" className="text-xl font-semibold">
          {copy.title}
        </h2>
        <p className="text-base text-muted">{copy.body(minutes)}</p>
      </div>
      <form action={formAction} className="grid max-w-xl gap-4" noValidate>
        <div className="grid gap-2">
          <label htmlFor="admin-password" className={LABEL}>
            {copy.password}
          </label>
          <PasswordInput
            id="admin-password"
            name="password"
            autoComplete="current-password"
            required
            {...fieldErrorProps("admin-password", error)}
          />
          <FieldError of="admin-password" message={error} />
        </div>
        {asked ? <p className="text-base text-clay">{copy.asked}</p> : null}
        <ActionButton type="submit" disabled={isPending} className="justify-self-start">
          {isPending ? copy.pending : copy.submit}
        </ActionButton>
      </form>
    </LeadCard>
  );
}

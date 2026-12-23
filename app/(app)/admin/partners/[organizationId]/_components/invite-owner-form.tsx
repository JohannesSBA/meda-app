"use client";

import { useActionState } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { ActionToast } from "@/components/ui/toaster";
import { ADMIN_PARTNERS_COPY } from "@/lib/admin-partners-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_LIMITS, type PartnerFormState } from "@/lib/organizations/partner-form";

type InviteOwnerFormProps = {
  action: (previous: PartnerFormState, formData: FormData) => Promise<PartnerFormState>;
  /** The address already invited, when this replaces an invite. */
  invitedEmail?: string;
};

/** Sends the owner's invite, or a new link in place of the old one. */
export function InviteOwnerForm({ action, invitedEmail }: InviteOwnerFormProps) {
  const copy = ADMIN_PARTNERS_COPY[useLocale()];
  const [state, formAction, isPending] = useActionState(action, null);
  // A problem with the address stays beside the field; anything else is a toast (issue #102).
  const error = state?.errors.email ? copy.fieldErrors[state.errors.email] : null;
  const hasHint = invitedEmail !== undefined;
  return (
    <form action={formAction} className="grid max-w-2xl gap-2" noValidate>
      <label htmlFor="owner-email" className={LABEL}>
        {copy.form.email}
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id="owner-email"
          name="email"
          type="email"
          autoComplete="off"
          maxLength={PARTNER_LIMITS.emailMax}
          defaultValue={state?.values.email ?? invitedEmail}
          aria-invalid={error ? true : undefined}
          aria-describedby={[hasHint ? "owner-email-hint" : null, error ? "owner-email-error" : null].filter(Boolean).join(" ") || undefined}
          className={`${FIELD} min-w-0 flex-1 basis-64`}
        />
        <ActionButton type="submit" variant="quiet" disabled={isPending}>
          {isPending ? copy.owner.sending : hasHint ? copy.owner.sendAgain : copy.owner.send}
        </ActionButton>
      </div>
      {error ? (
        <p id="owner-email-error" role="alert" className="text-sm font-medium text-clay">
          {error}
        </p>
      ) : null}
      <ActionToast state={state} read={(result) => (result && !result.errors.email ? { kind: "error", text: copy.formErrors[result.formError] } : null)} />
      {hasHint ? (
        <p id="owner-email-hint" className="text-sm text-muted">
          {copy.owner.resendHint}
        </p>
      ) : null}
    </form>
  );
}

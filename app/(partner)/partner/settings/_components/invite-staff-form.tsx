"use client";

import { useActionState } from "react";
import type { TeamFormState } from "@/app/(partner)/partner/settings/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_LIMITS } from "@/lib/organizations/partner-form";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";

type InviteStaffFormProps = { action: (previous: TeamFormState, formData: FormData) => Promise<TeamFormState> };

/** Emails someone a link to join the staff. */
export function InviteStaffForm({ action }: InviteStaffFormProps) {
  const copy = PARTNER_WORKSPACE_COPY[useLocale()].team;
  const [state, formAction, isPending] = useActionState(action, null);
  const hasError = state !== null && "error" in state;
  // A problem with the typed address stays beside the field; any other result is a toast (issue #102).
  const fieldError = fieldErrorOf(state, "email");
  return (
    <form action={formAction} className="grid gap-3" noValidate>
      <div className="grid gap-2">
        <label htmlFor="staff-email" className={LABEL}>
          {copy.email}
        </label>
        <input
          id="staff-email"
          name="email"
          type="email"
          autoComplete="off"
          maxLength={PARTNER_LIMITS.emailMax}
          defaultValue={hasError ? state.email : undefined}
          {...fieldErrorProps("staff-email", fieldError, "staff-email-hint")}
          className={FIELD}
        />
        <p id="staff-email-hint" className="text-sm text-muted">
          {copy.emailHint}
        </p>
        <FieldError of="staff-email" message={fieldError} />
      </div>
      <ActionToast state={state} />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.inviting : copy.invite}
      </ActionButton>
    </form>
  );
}

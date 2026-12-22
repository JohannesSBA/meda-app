"use client";

import { useActionState } from "react";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import type { TeamFormState } from "@/app/(partner)/partner/settings/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_LIMITS } from "@/lib/organizations/partner-form";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

type InviteStaffFormProps = { action: (previous: TeamFormState, formData: FormData) => Promise<TeamFormState> };

/** Emails someone a link to join the staff. */
export function InviteStaffForm({ action }: InviteStaffFormProps) {
  const copy = PARTNER_WORKSPACE_COPY[useLocale()].team;
  const [state, formAction, isPending] = useActionState(action, null);
  const hasError = state !== null && "error" in state;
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
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? "staff-email-hint staff-email-error" : "staff-email-hint"}
          className={FIELD}
        />
        <p id="staff-email-hint" className="text-sm text-muted">
          {copy.emailHint}
        </p>
      </div>
      <FormStatus state={state} errorId="staff-email-error" />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.inviting : copy.invite}
      </ActionButton>
    </form>
  );
}

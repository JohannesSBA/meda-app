"use client";

import { useActionState, useRef } from "react";
import type { TeamFormState } from "@/app/(partner)/partner/settings/actions";
import { RoleFields } from "@/app/(partner)/partner/settings/_components/role-fields";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { submitInPlace } from "@/components/ui/submit-in-place";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_LIMITS } from "@/lib/organizations/partner-form";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";

type InviteStaffFormProps = { action: (previous: TeamFormState, formData: FormData) => Promise<TeamFormState> };

/** Emails someone a link to join the staff, with the role they get. What was typed stays until an invite is saved. */
export function InviteStaffForm({ action }: InviteStaffFormProps) {
  const copy = PARTNER_WORKSPACE_COPY[useLocale()].team;
  const form = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(async (previous: TeamFormState, formData: FormData) => {
    const next = await action(previous, formData);
    if (next && "notice" in next) form.current?.reset();
    return next;
  }, null);
  // A problem with the typed address or the role stays beside the field; any other result is a toast (issue #102).
  const fieldError = fieldErrorOf(state, "email");
  return (
    <form ref={form} action={formAction} onSubmit={submitInPlace(formAction)} className="grid gap-4" noValidate>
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
          {...fieldErrorProps("staff-email", fieldError, "staff-email-hint")}
          className={FIELD}
        />
        <p id="staff-email-hint" className="text-sm text-muted">
          {copy.emailHint}
        </p>
        <FieldError of="staff-email" message={fieldError} />
      </div>
      <RoleFields error={fieldErrorOf(state, "role")} />
      <ActionToast state={state} />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.inviting : copy.invite}
      </ActionButton>
    </form>
  );
}

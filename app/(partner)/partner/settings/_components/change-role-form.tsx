"use client";

import { useActionState } from "react";
import type { TeamFormState } from "@/app/(partner)/partner/settings/actions";
import { RoleFields } from "@/app/(partner)/partner/settings/_components/role-fields";
import { ActionButton } from "@/components/ui/action-button";
import { submitInPlace } from "@/components/ui/submit-in-place";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import type { StaffAccess } from "@/lib/organizations/rules";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";

type ChangeRoleFormProps = { access: StaffAccess; action: (previous: TeamFormState, formData: FormData) => Promise<TeamFormState> };

/** Gives someone on the staff another role (MED-64). */
export function ChangeRoleForm({ access, action }: ChangeRoleFormProps) {
  const copy = PARTNER_WORKSPACE_COPY[useLocale()].team;
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} onSubmit={submitInPlace(formAction)} className="grid gap-3 py-2">
      <RoleFields access={access} error={fieldErrorOf(state, "role")} />
      <ActionToast state={state} />
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.savingRole : copy.saveRole}
      </ActionButton>
    </form>
  );
}

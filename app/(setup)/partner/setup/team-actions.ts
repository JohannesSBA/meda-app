"use server";

import { inviteStaffAction, withdrawInviteAction, type TeamFormState } from "@/app/(partner)/partner/settings/actions";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { withErrorReporting } from "@/lib/errors";
import { leaveIfSetupIsOff } from "@/lib/organizations/setup-service";

/** Inviting and withdrawing as Settings does, while the setup wizard is on (MED-79). Both check who asks. */
export const inviteFromSetupAction = withErrorReporting(
  { operation: "organizations.invite_from_setup_action" },
  async (previous: TeamFormState, formData: FormData): Promise<TeamFormState> => {
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    await leaveIfSetupIsOff();
    return inviteStaffAction(previous, formData);
  },
);

export const withdrawFromSetupAction = withErrorReporting(
  { operation: "organizations.withdraw_from_setup_action" },
  async (inviteId: string): Promise<TeamFormState> => {
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    await leaveIfSetupIsOff();
    return withdrawInviteAction(inviteId);
  },
);

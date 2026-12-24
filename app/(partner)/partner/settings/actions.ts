"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { DEVICES_COPY } from "@/lib/devices/copy";
import { endStaffDevices } from "@/lib/devices/service";
import { withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { parseEmailField, parseStaffAccess } from "@/lib/organizations/partner-form";
import { changeTeamAccess, inviteToTeam, loadMembership, removeFromTeam, withdrawInvite } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

/** What a staff form shows after a submit. `field` marks an error about one field: it stays beside it, everything else is a toast. */
export type TeamFormState = { notice: string } | { error: string; field?: "email" | "role" } | null;

/** The signed-in person's id. Whether they own a partner is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

export const inviteStaffAction = withErrorReporting(
  { operation: "organizations.invite_staff_action" },
  async (_previous: TeamFormState, formData: FormData): Promise<TeamFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PARTNER_WORKSPACE_COPY[await getLocale()].team;
    const parsed = parseEmailField(formData);
    if (!parsed.ok) return { error: parsed.errors.email === "required" ? copy.errors.required : copy.errors.email, field: "email" };
    const access = parseStaffAccess(formData);
    if (!access) return { error: copy.errors.role, field: "role" };
    // Asked first, so only an owner can use up the tries for that address.
    if ((await loadMembership(ownerId))?.role !== "owner") return { error: copy.errors["not-owner"] };
    const limited = await refusedByLimit("inviteStaff", { account: ownerId, email: parsed.input });
    if (limited) return { error: limited };
    const result = await inviteToTeam({ ownerId, email: parsed.input, access, now: new Date() });
    if (!result.ok) return { error: copy.errors[result.reason], field: result.reason.startsWith("email") ? "email" : undefined };
    refresh();
    // Saved but not emailed is still a failure the owner must act on: an error, and the form keeps the address to send again.
    if (!result.emailed) return { error: copy.notSent(parsed.input) };
    return { notice: copy.sent(parsed.input) };
  },
);

export const withdrawInviteAction = withErrorReporting(
  { operation: "organizations.withdraw_invite_action" },
  async (inviteId: string): Promise<TeamFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PARTNER_WORKSPACE_COPY[await getLocale()].team;
    const result = await withdrawInvite({ ownerId, inviteId });
    if (!result.ok) return { error: copy.errors[result.reason] };
    refresh();
    return { notice: copy.withdrawn };
  },
);

/** Gives a staff member another role (MED-64). */
export const changeRoleAction = withErrorReporting(
  { operation: "organizations.change_staff_role_action" },
  async (userId: string, _previous: TeamFormState, formData: FormData): Promise<TeamFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PARTNER_WORKSPACE_COPY[await getLocale()].team;
    const access = parseStaffAccess(formData);
    if (!access) return { error: copy.errors.role, field: "role" };
    const result = await changeTeamAccess({ ownerId, userId, access });
    if (!result.ok) return { error: copy.errors[result.reason] };
    refresh();
    return { notice: copy.roleSaved };
  },
);

/** Signs a staff member out on every device, for a lost phone (MED-43). They can sign in again. */
export const signOutStaffAction = withErrorReporting(
  { operation: "organizations.sign_out_staff_action" },
  async (userId: string): Promise<TeamFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    const result = await endStaffDevices({ ownerId, userId });
    if (!result.ok) return { error: PARTNER_WORKSPACE_COPY[locale].team.errors[result.reason] };
    return { notice: DEVICES_COPY[locale].staff.signedOut };
  },
);

export const removeStaffAction = withErrorReporting(
  { operation: "organizations.remove_staff_action" },
  async (userId: string): Promise<TeamFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PARTNER_WORKSPACE_COPY[await getLocale()].team;
    const result = await removeFromTeam({ ownerId, userId });
    if (!result.ok) return { error: copy.errors[result.reason] };
    refresh();
    return { notice: copy.removed };
  },
);

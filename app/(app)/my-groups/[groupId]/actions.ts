"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { parseNewGroup } from "@/lib/groups/rules";
import {
  deleteMyGroup,
  editMyGroup,
  leaveMyGroup,
  promoteGroupMember,
  removeGroupMember,
  resetGroupInvite,
} from "@/lib/groups/service";
import { SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";

/** The group page's words in the reader's language. */
async function detailCopy() {
  return GROUPS_COPY[await getLocale()].detail;
}

/** What a group-page form shows after it runs: a short confirmation or a refusal. */
export type GroupNotice = { tone: "ok" | "error"; message: string } | null;

async function requireUser() {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}

function target(formData: FormData): string {
  const value = formData.get("userId");
  return typeof value === "string" ? value : "";
}

/** Removes the member named in the form from the group bound as the first argument. */
export const removeMemberAction = withErrorReporting(
  (...[groupId]: [string, GroupNotice, FormData]) => ({ operation: "groups.remove_member_action", details: { groupId } }),
  async (groupId: string, _previous: GroupNotice, formData: FormData): Promise<GroupNotice> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };
    const result = await removeGroupMember({ groupId, actorId: user.id, targetId: target(formData) });
    if (!result.ok) return { tone: "error", message: (await detailCopy()).refusals[result.reason] };
    refresh();
    return null;
  },
);

export const promoteMemberAction = withErrorReporting(
  (...[groupId]: [string, GroupNotice, FormData]) => ({ operation: "groups.promote_member_action", details: { groupId } }),
  async (groupId: string, _previous: GroupNotice, formData: FormData): Promise<GroupNotice> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };
    const result = await promoteGroupMember({ groupId, actorId: user.id, targetId: target(formData) });
    if (!result.ok) return { tone: "error", message: (await detailCopy()).refusals[result.reason] };
    refresh();
    return null;
  },
);

export const resetInviteAction = withErrorReporting(
  (...[groupId]: [string, GroupNotice, FormData]) => ({ operation: "groups.reset_invite_action", details: { groupId } }),
  async (groupId: string): Promise<GroupNotice> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };
    const result = await resetGroupInvite({ groupId, userId: user.id });
    if (!result.ok) return { tone: "error", message: (await detailCopy()).refusals[result.reason] };
    refresh();
    return { tone: "ok", message: (await detailCopy()).invite.resetDone };
  },
);

export const editGroupAction = withErrorReporting(
  (...[groupId]: [string, GroupNotice, FormData]) => ({ operation: "groups.edit_action", details: { groupId } }),
  async (groupId: string, _previous: GroupNotice, formData: FormData): Promise<GroupNotice> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };
    const parsed = parseNewGroup(formData, await getLocale());
    if (!parsed.ok) return { tone: "error", message: parsed.error };
    const result = await editMyGroup({ groupId, userId: user.id, input: parsed.input });
    if (!result.ok) return { tone: "error", message: (await detailCopy()).refusals[result.reason] };
    refresh();
    return { tone: "ok", message: (await detailCopy()).edit.saved };
  },
);

/** Leaves the group, then goes back to the list of groups. */
export const leaveGroupAction = withErrorReporting(
  (...[groupId]: [string, GroupNotice, FormData]) => ({ operation: "groups.leave_action", details: { groupId } }),
  async (groupId: string): Promise<GroupNotice> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };
    const result = await leaveMyGroup({ groupId, userId: user.id });
    if (!result.ok) return { tone: "error", message: (await detailCopy()).refusals[result.reason] };
    redirect(SIGNED_IN_ROUTES.myGroups);
  },
);

/** Deletes the group after the organizer ticks the confirmation, then goes back to the list. */
export const deleteGroupAction = withErrorReporting(
  (...[groupId]: [string, GroupNotice, FormData]) => ({ operation: "groups.delete_action", details: { groupId } }),
  async (groupId: string, _previous: GroupNotice, formData: FormData): Promise<GroupNotice> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };
    if (formData.get("confirm") !== "yes") return { tone: "error", message: (await detailCopy()).remove.confirmNeeded };
    const result = await deleteMyGroup({ groupId, userId: user.id });
    if (!result.ok) return { tone: "error", message: (await detailCopy()).refusals[result.reason] };
    redirect(SIGNED_IN_ROUTES.myGroups);
  },
);

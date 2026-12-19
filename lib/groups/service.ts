import "server-only";
import { appUrl } from "@/lib/app-url";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { listGroupGames, type OpenEvent } from "@/lib/events/queries";
import {
  deleteGroup,
  editGroup,
  joinByInvite,
  leaveGroup,
  listMembers,
  previewInvite,
  promoteMember,
  removeMember,
  resetInviteCode,
  type GroupMember,
} from "@/lib/groups/members";
import { getGroupForMember, isMemberOf, listGroupsForAdmin, setGroupVerified, type MyGroup } from "@/lib/groups/queries";
import type { NewGroupInput } from "@/lib/groups/rules";
import { joinPath } from "@/lib/routes";

/** How many upcoming games the group page lists. */
export const GROUP_GAMES_LIMIT = 10;

export type GroupPageView = {
  group: MyGroup;
  members: GroupMember[];
  games: OpenEvent[];
  /** The full invite link, for organizers only. */
  inviteUrl: string | null;
};

/** Everything a group's page shows to `userId`, or null when they aren't a member. */
export const loadGroupPage = withErrorReporting(
  ({ groupId, userId }: { groupId: string; userId: string; now: Date }) => ({ operation: "groups.page", userId, details: { groupId } }),
  async ({ groupId, userId, now }: { groupId: string; userId: string; now: Date }): Promise<GroupPageView | null> => {
    const db = getDb();
    const group = await getGroupForMember(db, { groupId, userId });
    if (!group) return null;
    const [members, games] = await Promise.all([
      listMembers(db, group.id),
      listGroupGames(db, { groupId: group.id, now, limit: GROUP_GAMES_LIMIT }),
    ]);
    return { group, members, games, inviteUrl: group.role === "organizer" ? appUrl(joinPath(group.inviteCode)) : null };
  },
);

/** Whether `userId` belongs to the group, so a page only links members to it (its page 404s for anyone else). */
export const loadIsGroupMember = withErrorReporting(
  ({ groupId, userId }: { groupId: string; userId: string }) => ({ operation: "groups.is_member", userId, details: { groupId } }),
  async ({ groupId, userId }: { groupId: string; userId: string }): Promise<boolean> => isMemberOf(getDb(), { groupId, userId }),
);

export const loadInvite = withErrorReporting(
  ({ userId }: { code: string; userId: string }) => ({ operation: "groups.invite_preview", userId }),
  ({ code, userId }: { code: string; userId: string }) => previewInvite(getDb(), { code, userId }),
);

export const joinGroup = withErrorReporting(
  ({ user }: { code: string; user: { id: string; name: string }; now: Date }) => ({ operation: "groups.join", userId: user.id }),
  (input: { code: string; user: { id: string; name: string }; now: Date }) => joinByInvite(getDb(), input),
);

type Change = { groupId: string; actorId: string; targetId: string };

export const removeGroupMember = withErrorReporting(
  ({ groupId, actorId }: Change) => ({ operation: "groups.remove_member", userId: actorId, details: { groupId } }),
  (input: Change) => removeMember(getDb(), input),
);

export const promoteGroupMember = withErrorReporting(
  ({ groupId, actorId }: Change) => ({ operation: "groups.promote_member", userId: actorId, details: { groupId } }),
  (input: Change) => promoteMember(getDb(), input),
);

type Mine = { groupId: string; userId: string };

export const leaveMyGroup = withErrorReporting(
  ({ groupId, userId }: Mine) => ({ operation: "groups.leave", userId, details: { groupId } }),
  (input: Mine) => leaveGroup(getDb(), input),
);

export const resetGroupInvite = withErrorReporting(
  ({ groupId, userId }: Mine) => ({ operation: "groups.reset_invite", userId, details: { groupId } }),
  (input: Mine) => resetInviteCode(getDb(), input),
);

export const deleteMyGroup = withErrorReporting(
  ({ groupId, userId }: Mine) => ({ operation: "groups.delete", userId, details: { groupId } }),
  (input: Mine) => deleteGroup(getDb(), input),
);

export const editMyGroup = withErrorReporting(
  ({ groupId, userId }: Mine & { input: NewGroupInput }) => ({ operation: "groups.edit", userId, details: { groupId } }),
  (input: Mine & { input: NewGroupInput }) => editGroup(getDb(), input),
);

/** Gives or takes away a group's verified badge (issue #79). The caller has checked `adminId` is an admin. */
export const verifyGroup = withErrorReporting(
  ({ groupId, adminId, verified }: { groupId: string; adminId: string; verified: boolean; reviewedName?: string; now: Date }) => ({
    operation: verified ? "groups.verify" : "groups.unverify",
    userId: adminId,
    details: { groupId },
  }),
  (input: { groupId: string; adminId: string; verified: boolean; reviewedName?: string; now: Date }) => setGroupVerified(getDb(), input),
);

/** Groups for the admin verification list, a page at a time. */
export const findGroupsForAdmin = withErrorReporting(
  ({ query, page }: { query: string; page: number }) => ({ operation: "groups.admin_list", details: { query, page } }),
  (input: { query: string; page: number }) => listGroupsForAdmin(getDb(), input),
);

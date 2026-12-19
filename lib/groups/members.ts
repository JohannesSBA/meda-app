import { and, asc, count, eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";
import { GROUP_NAME_UNIQUE_INDEX } from "@/lib/groups/queries";
import { groupMembers, groups, userProfiles, type GroupRow } from "@/lib/db/schema";
import { rememberPerson } from "@/lib/people/queries";
import { decideLeave, decidePromote, decideRemove, isInviteCode, type MemberChangeRefusal } from "@/lib/groups/member-rules";
import type { GroupRole, NewGroupInput } from "@/lib/groups/rules";
import { isUuid } from "@/lib/uuid";

/**
 * Group membership changes (issue #34). Each change runs in a transaction that first locks the
 * group's row, so two organizers acting at once queue up instead of, say, both leaving.
 */

/** One person in a group, as the member list shows them. */
export type GroupMember = { userId: string; name: string | null; role: GroupRole; joinedAt: Date };

/** The group's members, organizers first, then by when they joined. */
export async function listMembers(db: Database, groupId: string): Promise<GroupMember[]> {
  return db
    .select({ userId: groupMembers.userId, name: userProfiles.name, role: groupMembers.role, joinedAt: groupMembers.joinedAt })
    .from(groupMembers)
    .leftJoin(userProfiles, eq(userProfiles.userId, groupMembers.userId))
    .where(eq(groupMembers.groupId, groupId))
    .orderBy(sql`case when ${groupMembers.role} = 'organizer' then 0 else 1 end`, asc(groupMembers.joinedAt), asc(groupMembers.userId));
}

/** What someone opening an invite link sees: the group, and whether they are already in it. */
export type InvitePreview = { group: Pick<GroupRow, "id" | "name" | "kind" | "area">; memberCount: number; isMember: boolean };

export async function previewInvite(db: Database, { code, userId }: { code: string; userId: string }): Promise<InvitePreview | null> {
  if (!isInviteCode(code)) return null;
  const [row] = await db
    .select({
      group: { id: groups.id, name: groups.name, kind: groups.kind, area: groups.area },
      memberCount: sql<number>`(select count(*)::int from ${groupMembers} as m where m.group_id = ${groups}.id)`,
      isMember: sql<boolean>`exists (select 1 from ${groupMembers} as m where m.group_id = ${groups}.id and m.user_id = ${userId})`,
    })
    .from(groups)
    .where(eq(groups.inviteCode, code));
  return row ?? null;
}

async function lockGroup(tx: Database, groupId: string): Promise<GroupRow | null> {
  const [row] = await tx.select().from(groups).where(eq(groups.id, groupId)).for("update");
  return row ?? null;
}

async function roleOf(tx: Database, groupId: string, userId: string): Promise<GroupRole | null> {
  const [row] = await tx
    .select({ role: groupMembers.role })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
  return row?.role ?? null;
}

/** Joins the group whose invite code this is. Joining twice is fine: it just opens the group. */
export async function joinByInvite(
  db: Database,
  { code, user, now }: { code: string; user: { id: string; name: string }; now: Date },
): Promise<{ ok: true; groupId: string; joined: boolean } | { ok: false }> {
  if (!user.id) throw new Error("joinByInvite needs the person's id");
  if (!isInviteCode(code)) return { ok: false };
  return db.transaction(async (tx) => {
    const [group] = await tx.select({ id: groups.id }).from(groups).where(eq(groups.inviteCode, code)).for("update");
    if (!group) return { ok: false };
    const inserted = await tx
      .insert(groupMembers)
      .values({ groupId: group.id, userId: user.id, role: "member", joinedAt: now })
      .onConflictDoNothing()
      .returning({ userId: groupMembers.userId });
    await rememberPerson(tx, { userId: user.id, name: user.name, now });
    return { ok: true, groupId: group.id, joined: inserted.length > 0 };
  });
}

export type MemberChangeResult = { ok: true } | { ok: false; reason: MemberChangeRefusal | "no-group" };

export async function removeMember(
  db: Database,
  { groupId, actorId, targetId }: { groupId: string; actorId: string; targetId: string },
): Promise<MemberChangeResult> {
  if (!isUuid(groupId)) return { ok: false, reason: "no-group" };
  return db.transaction(async (tx) => {
    if (!(await lockGroup(tx, groupId))) return { ok: false, reason: "no-group" };
    const [actorRole, targetRole] = await Promise.all([roleOf(tx, groupId, actorId), roleOf(tx, groupId, targetId)]);
    const decision = decideRemove({ actorRole, targetRole, isSelf: actorId === targetId });
    if (!decision.ok) return decision;
    await tx.delete(groupMembers).where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetId)));
    return { ok: true };
  });
}

export async function promoteMember(
  db: Database,
  { groupId, actorId, targetId }: { groupId: string; actorId: string; targetId: string },
): Promise<MemberChangeResult> {
  if (!isUuid(groupId)) return { ok: false, reason: "no-group" };
  return db.transaction(async (tx) => {
    if (!(await lockGroup(tx, groupId))) return { ok: false, reason: "no-group" };
    const [actorRole, targetRole] = await Promise.all([roleOf(tx, groupId, actorId), roleOf(tx, groupId, targetId)]);
    const decision = decidePromote({ actorRole, targetRole });
    if (!decision.ok) return decision;
    await tx
      .update(groupMembers)
      .set({ role: "organizer" })
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetId)));
    return { ok: true };
  });
}

export type LeaveResult = { ok: true; deletedGroup: boolean } | { ok: false; reason: "no-group" | "not-member" | "last-organizer" };

/** Leaves the group; the last person out deletes it (lib/groups/member-rules.ts, decideLeave). */
export async function leaveGroup(db: Database, { groupId, userId }: { groupId: string; userId: string }): Promise<LeaveResult> {
  if (!isUuid(groupId)) return { ok: false, reason: "no-group" };
  return db.transaction(async (tx) => {
    if (!(await lockGroup(tx, groupId))) return { ok: false, reason: "no-group" };
    const [counts] = await tx
      .select({
        members: count(),
        organizers: sql<number>`count(*) filter (where ${groupMembers.role} = 'organizer')::int`,
      })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, groupId));
    const decision = decideLeave({ role: await roleOf(tx, groupId, userId), organizers: counts.organizers, members: counts.members });
    if (!decision.ok) return decision;
    if (decision.deleteGroup) await tx.delete(groups).where(eq(groups.id, groupId));
    else await tx.delete(groupMembers).where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
    return { ok: true, deletedGroup: decision.deleteGroup };
  });
}

export type OrganizerResult = { ok: true } | { ok: false; reason: "no-group" | "not-organizer" };

async function asOrganizer(
  db: Database,
  { groupId, userId }: { groupId: string; userId: string },
  change: (tx: Database) => Promise<void>,
): Promise<OrganizerResult> {
  if (!isUuid(groupId)) return { ok: false, reason: "no-group" };
  return db.transaction(async (tx) => {
    if (!(await lockGroup(tx, groupId))) return { ok: false, reason: "no-group" };
    if ((await roleOf(tx, groupId, userId)) !== "organizer") return { ok: false, reason: "not-organizer" };
    await change(tx);
    return { ok: true };
  });
}

export type EditGroupResult = OrganizerResult | { ok: false; reason: "name-taken" };

/**
 * Renames the group or changes its kind or area. Organizers only. A new name clears the verified
 * badge (issue #79). A name another group already
 * has (ignoring case and outer spaces) is refused with "name-taken" (issue #77).
 */
export async function editGroup(
  db: Database,
  { groupId, userId, input }: { groupId: string; userId: string; input: NewGroupInput },
): Promise<EditGroupResult> {
  try {
    return await asOrganizer(db, { groupId, userId }, async (tx) => {
      // A new name loses the verified badge (issue #79) until an admin checks it again; a change
      // of case or outer spaces keeps it, as those names count as the same (issue #77).
      const sameName = sql`lower(btrim(${groups.name})) = lower(btrim(${input.name}))`;
      await tx
        .update(groups)
        .set({
          ...input,
          verifiedAt: sql`case when ${sameName} then ${groups.verifiedAt} end`,
          verifiedBy: sql`case when ${sameName} then ${groups.verifiedBy} end`,
        })
        .where(eq(groups.id, groupId));
    });
  } catch (error) {
    if (isUniqueViolation(error, GROUP_NAME_UNIQUE_INDEX)) return { ok: false, reason: "name-taken" };
    throw error;
  }
}

/** Replaces the invite code, so the old link stops working. Organizers only. */
export function resetInviteCode(db: Database, { groupId, userId }: { groupId: string; userId: string }) {
  return asOrganizer(db, { groupId, userId }, async (tx) => {
    await tx.update(groups).set({ inviteCode: sql`replace(gen_random_uuid()::text, '-', '')` }).where(eq(groups.id, groupId));
  });
}

/** Deletes the group and its member list. Events stay. Organizers only. */
export function deleteGroup(db: Database, { groupId, userId }: { groupId: string; userId: string }) {
  return asOrganizer(db, { groupId, userId }, async (tx) => {
    await tx.delete(groups).where(eq(groups.id, groupId));
  });
}

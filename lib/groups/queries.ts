import { recordAdminAction } from "@/lib/admin/queries";
import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { groupMembers, groups, type GroupRow } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";
import { isUuid } from "@/lib/uuid";
import type { GroupRole, NewGroupInput } from "@/lib/groups/rules";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

/**
 * Creates a group with `userId` as its organizer, in one statement so there is never a group
 * without its organizer, and no transaction round trips. Returns the new id.
 */
export async function createGroup(db: Database, { userId, input }: { userId: string; input: NewGroupInput }): Promise<string> {
  if (!userId) throw new Error("createGroup needs the signed-in person's id");
  const id = randomUUID();
  await db.execute(sql`
    with new_group as (
      insert into ${groups} (id, name, kind, area, created_by)
      values (${id}, ${input.name}, ${input.kind}, ${input.area}, ${userId})
      returning id
    )
    insert into ${groupMembers} (group_id, user_id, role)
    select id, ${userId}, 'organizer' from new_group
  `);
  return id;
}

/** The unique index that keeps group names apart (issue #77; lib/db/schema.ts). */
export const GROUP_NAME_UNIQUE_INDEX = "groups_name_unique_idx";

export type StartGroupResult = { ok: true; groupId: string } | { ok: false; reason: "name-taken" };

/**
 * Creates a group like `createGroup`, but answers "name-taken" when another group already has the
 * name (ignoring case and outer spaces). The database decides, so two people starting groups with
 * the same name at the same moment can't both get it.
 */
export async function startGroup(db: Database, input: { userId: string; input: NewGroupInput }): Promise<StartGroupResult> {
  try {
    return { ok: true, groupId: await createGroup(db, input) };
  } catch (error) {
    if (isUniqueViolation(error, GROUP_NAME_UNIQUE_INDEX)) return { ok: false, reason: "name-taken" };
    throw error;
  }
}

/** A group as one of its members sees it. */
export type MyGroup = GroupRow & { role: GroupRole; memberCount: number };

const memberCount = sql<number>`(select count(*)::int from ${groupMembers} as everyone where everyone.group_id = ${groups.id})`;

/** The groups `userId` belongs to, by name, a page at a time. */
export async function listMyGroups(db: Database, { userId, page }: { userId: string; page: number }): Promise<Page<MyGroup>> {
  if (!userId) throw new Error("listMyGroups needs the signed-in person's id");
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select({ group: groups, role: groupMembers.role, memberCount })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(eq(groupMembers.userId, userId))
    .orderBy(asc(sql`lower(${groups.name})`), asc(groups.id))
    .limit(limit)
    .offset(offset);
  return toPage(
    rows.map((row) => ({ ...row.group, role: row.role, memberCount: row.memberCount })),
    page,
  );
}


/** The group, if it exists and `userId` belongs to it; null otherwise (including a malformed id). */
export async function getGroupForMember(
  db: Database,
  { groupId, userId }: { groupId: string; userId: string },
): Promise<MyGroup | null> {
  if (!userId) throw new Error("getGroupForMember needs the signed-in person's id");
  if (!isUuid(groupId)) return null;
  const [row] = await db
    .select({ group: groups, role: groupMembers.role, memberCount })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
  return row ? { ...row.group, role: row.role, memberCount: row.memberCount } : null;
}

/** Whether `userId` belongs to the group. */
export async function isMemberOf(db: Database, { groupId, userId }: { groupId: string; userId: string }): Promise<boolean> {
  const [row] = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
  return row !== undefined;
}

/** A group as an admin sees it in the verification list (issue #79). */
export type AdminGroup = Pick<GroupRow, "id" | "name" | "kind" | "area" | "createdAt" | "verifiedAt"> & { memberCount: number };

/**
 * Every group, a page at a time, verified ones last, for admins to verify (issue #79). With `query`,
 * only names containing it (ignoring case).
 */
export async function listGroupsForAdmin(db: Database, { query, page }: { query: string; page: number }): Promise<Page<AdminGroup>> {
  const { limit, offset } = pageWindow(page);
  const term = query.trim();
  const rows = await db
    .select({ id: groups.id, name: groups.name, kind: groups.kind, area: groups.area, createdAt: groups.createdAt, verifiedAt: groups.verifiedAt, memberCount })
    .from(groups)
    .where(term ? sql`strpos(lower(${groups.name}), lower(${term})) > 0` : undefined)
    .orderBy(sql`${groups.verifiedAt} is not null`, asc(sql`lower(${groups.name})`), asc(groups.id))
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}

export type VerifyResult = { ok: true } | { ok: false; reason: "no-group" | "renamed" };

/**
 * Gives the group Meda's verified badge, recording when and which admin, or takes it away.
 * The caller checks that `adminId` is an admin (lib/admin/rules.ts). Logged for the admin page (issue #80).
 */
export async function setGroupVerified(
  db: Database,
  {
    groupId,
    adminId,
    verified,
    reviewedName,
    now,
  }: {
    groupId: string;
    adminId: string;
    verified: boolean;
    /** The name the admin saw. Verifying needs it to still be the group's name, ignoring case and outer spaces. */
    reviewedName?: string;
    now: Date;
  },
): Promise<VerifyResult> {
  if (!adminId) throw new Error("setGroupVerified needs the admin's id");
  if (!isUuid(groupId)) return { ok: false, reason: "no-group" };
  if (verified && !reviewedName?.trim()) return { ok: false, reason: "renamed" };
  return db.transaction(async (tx) => {
    // One conditional update, so a rename between the admin's check and this write can't slip past.
    const updated = await tx
      .update(groups)
      .set(verified ? { verifiedAt: now, verifiedBy: adminId } : { verifiedAt: null, verifiedBy: null })
      .where(
        and(
          eq(groups.id, groupId),
          verified ? sql`lower(btrim(${groups.name})) = lower(btrim(${reviewedName ?? ""}))` : undefined,
        ),
      )
      .returning({ id: groups.id, name: groups.name });
    if (updated.length === 0) {
      const [exists] = await tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId));
      return { ok: false, reason: exists ? "renamed" : "no-group" };
    }
    await recordAdminAction(tx, {
      adminId,
      action: verified ? "verify_group" : "unverify_group",
      targetKind: "group",
      targetId: groupId,
      targetLabel: updated[0].name,
      now,
    });
    return { ok: true };
  });
}

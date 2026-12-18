import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { groupMembers, groups, type GroupRow } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { GROUP_AREA_MAX_LENGTH, GROUP_NAME_MAX_LENGTH, isGroupKind, type GroupKind, type GroupRole } from "@/lib/group-rules";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

export type NewGroupInput = { name: string; kind: GroupKind; area: string };

/** What the "Start a group" form shows after a failed submit. */
export type NewGroupFormState = {
  error: string;
  /** Echoed back so the form keeps what the person typed. */
  values: { name: string; kind: string; area: string };
} | null;

type Parsed<T> = { ok: true; input: T } | { ok: false; error: string };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/** Validates the "Start a group" form. */
export function parseNewGroup(formData: FormData): Parsed<NewGroupInput> {
  const errors = GROUPS_COPY.form.errors;
  const name = text(formData, "name");
  const kind = text(formData, "kind");
  const area = text(formData, "area");
  if (!name) return { ok: false, error: errors.nameRequired };
  if (name.length > GROUP_NAME_MAX_LENGTH) return { ok: false, error: errors.nameTooLong };
  if (!isGroupKind(kind)) return { ok: false, error: errors.kindRequired };
  if (area.length > GROUP_AREA_MAX_LENGTH) return { ok: false, error: errors.areaTooLong };
  return { ok: true, input: { name, kind, area } };
}

/**
 * Creates a group with `userId` as its organizer, in one statement so there is never a group
 * without its organizer (Neon's HTTP driver can't hold a transaction open). Returns the new id.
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

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The group, if it exists and `userId` belongs to it; null otherwise (including a malformed id). */
export async function getGroupForMember(
  db: Database,
  { groupId, userId }: { groupId: string; userId: string },
): Promise<MyGroup | null> {
  if (!userId) throw new Error("getGroupForMember needs the signed-in person's id");
  if (!UUID_SHAPE.test(groupId)) return null;
  const [row] = await db
    .select({ group: groups, role: groupMembers.role, memberCount })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
  return row ? { ...row.group, role: row.role, memberCount: row.memberCount } : null;
}

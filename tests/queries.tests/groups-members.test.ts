// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { groupMembers, groups, users } from "@/lib/db/schema";
import { addPeople, person } from "@/tests/support/test-people";
import { createTestDb } from "@/tests/support/test-db";
import { createGroup } from "@/lib/groups/queries";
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
} from "@/lib/groups/members";

const now = new Date("2026-12-18T10:00:00Z");
const ORG = "org";

describe("group membership", () => {
  let db: Database;
  let close: () => Promise<void>;
  let groupId: string;
  let code: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(async () => {
    await db.delete(groups);
    await db.delete(users);
    await addPeople(db, "org", "abebe", "someone", "derartu");
    groupId = await createGroup(db, { userId: ORG, input: { name: "Bole Tuesday futsal", kind: "pickup", area: "Bole" } });
    await addPeople(db, person(ORG, "Organizer One"), person("abebe", "Abebe Bikila"));
    [{ code }] = await db.select({ code: groups.inviteCode }).from(groups).where(eq(groups.id, groupId));
  });
  afterAll(async () => {
    await close();
  });

  const join = (id: string) => joinByInvite(db, { code, user: { id }, now });

  it("gives every group its own random invite code", async () => {
    const other = await createGroup(db, { userId: ORG, input: { name: "Another", kind: "team", area: "" } });
    const codes = await db.select({ code: groups.inviteCode }).from(groups);
    expect(codes.map((row) => row.code)).toHaveLength(2);
    expect(new Set(codes.map((row) => row.code)).size).toBe(2);
    expect(code).toMatch(/^[0-9a-f]{32}$/);
    expect(other).toBeTruthy();
  });

  it("previews the invite and joins once", async () => {
    expect(await previewInvite(db, { code, userId: "abebe" })).toMatchObject({
      group: { id: groupId, name: "Bole Tuesday futsal" },
      memberCount: 1,
      isMember: false,
    });
    expect(await join("abebe")).toEqual({ ok: true, groupId, joined: true });
    expect(await join("abebe")).toEqual({ ok: true, groupId, joined: false });
    expect(await previewInvite(db, { code, userId: "abebe" })).toMatchObject({ memberCount: 2, isMember: true });

    const members = await listMembers(db, groupId);
    expect(members.map((member) => [member.name, member.role])).toEqual([
      ["Organizer One", "organizer"],
      ["Abebe Bikila", "member"],
    ]);
  });

  it("refuses unknown and malformed codes", async () => {
    expect(await joinByInvite(db, { code: "0".repeat(32), user: { id: "x" }, now })).toEqual({ ok: false });
    expect(await joinByInvite(db, { code: "nope", user: { id: "x" }, now })).toEqual({ ok: false });
    expect(await previewInvite(db, { code: "nope", userId: "x" })).toBeNull();
  });

  it("stops the old link working once the code is reset", async () => {
    expect(await resetInviteCode(db, { groupId, userId: "abebe" })).toEqual({ ok: false, reason: "not-organizer" });
    expect(await resetInviteCode(db, { groupId, userId: ORG })).toEqual({ ok: true });
    expect(await join("late")).toEqual({ ok: false });
  });

  it("lets organizers promote and remove members, but not each other", async () => {
    await join("abebe");
    await join("derartu");
    expect(await removeMember(db, { groupId, actorId: "abebe", targetId: "derartu" })).toEqual({ ok: false, reason: "not-organizer" });
    expect(await promoteMember(db, { groupId, actorId: ORG, targetId: "abebe" })).toEqual({ ok: true });
    expect(await removeMember(db, { groupId, actorId: "abebe", targetId: ORG })).toEqual({ ok: false, reason: "organizer" });
    expect(await removeMember(db, { groupId, actorId: "abebe", targetId: "derartu" })).toEqual({ ok: true });
    expect((await listMembers(db, groupId)).map((member) => member.userId).sort()).toEqual(["abebe", ORG].sort());
  });

  it("keeps the last organizer until someone else organizes, and deletes the group when the last person leaves", async () => {
    await join("abebe");
    expect(await leaveGroup(db, { groupId, userId: ORG })).toEqual({ ok: false, reason: "last-organizer" });
    expect(await leaveGroup(db, { groupId, userId: "abebe" })).toEqual({ ok: true, deletedGroup: false });
    expect(await leaveGroup(db, { groupId, userId: "stranger" })).toEqual({ ok: false, reason: "not-member" });
    expect(await leaveGroup(db, { groupId, userId: ORG })).toEqual({ ok: true, deletedGroup: true });
    expect(await db.select().from(groups)).toEqual([]);
  });

  it("lets organizers edit and delete the group", async () => {
    await join("abebe");
    const input = { name: "Bole Thursday futsal", kind: "pickup" as const, area: "Bole" };
    expect(await editGroup(db, { groupId, userId: "abebe", input })).toEqual({ ok: false, reason: "not-organizer" });
    expect(await editGroup(db, { groupId, userId: ORG, input })).toEqual({ ok: true });
    expect((await db.select({ name: groups.name }).from(groups))[0].name).toBe("Bole Thursday futsal");
    expect(await deleteGroup(db, { groupId, userId: ORG })).toEqual({ ok: true });
    expect(await db.select().from(groupMembers)).toEqual([]);
    expect(await deleteGroup(db, { groupId, userId: ORG })).toEqual({ ok: false, reason: "no-group" });
  });

  it("refuses renaming to another group's name, but lets a group recase its own (issue #77)", async () => {
    await createGroup(db, { userId: "someone", input: { name: "Kazanchis runners", kind: "pickup", area: "" } });
    const taken = { name: " KAZANCHIS Runners ", kind: "pickup" as const, area: "Bole" };
    expect(await editGroup(db, { groupId, userId: ORG, input: taken })).toEqual({ ok: false, reason: "name-taken" });
    expect((await db.select({ name: groups.name }).from(groups).where(eq(groups.id, groupId)))[0].name).toBe("Bole Tuesday futsal");

    const recased = { name: "BOLE TUESDAY FUTSAL", kind: "pickup" as const, area: "Bole" };
    expect(await editGroup(db, { groupId, userId: ORG, input: recased })).toEqual({ ok: true });
  });
});

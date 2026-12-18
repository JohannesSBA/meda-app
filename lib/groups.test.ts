// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { groupMembers, groups } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import type { Database } from "@/lib/db/client";
import { createGroup, getGroupForMember, listMyGroups, parseNewGroup } from "@/lib/groups";
import { PAGE_SIZE } from "@/lib/pagination";

const ME = "user-me";
const SOMEONE = "user-someone";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("parseNewGroup", () => {
  it("accepts a name, a kind and an optional area, tidying spaces", () => {
    expect(parseNewGroup(form({ name: "  Bole   Tuesday futsal ", kind: "pickup", area: " Bole " }))).toEqual({
      ok: true,
      input: { name: "Bole Tuesday futsal", kind: "pickup", area: "Bole" },
    });
    expect(parseNewGroup(form({ name: "Lions", kind: "team" }))).toEqual({
      ok: true,
      input: { name: "Lions", kind: "team", area: "" },
    });
  });

  it("explains what's wrong", () => {
    expect(parseNewGroup(form({ name: " ", kind: "team" }))).toEqual({ ok: false, error: "Give the group a name." });
    expect(parseNewGroup(form({ name: "x".repeat(61), kind: "team" }))).toMatchObject({ ok: false });
    expect(parseNewGroup(form({ name: "Lions", kind: "league" }))).toEqual({
      ok: false,
      error: "Choose what kind of group it is.",
    });
    expect(parseNewGroup(form({ name: "Lions", kind: "team", area: "y".repeat(61) }))).toMatchObject({ ok: false });
  });
});

describe("groups in the database", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });

  beforeEach(async () => {
    await db.delete(groups);
  });

  afterAll(async () => {
    await close();
  });

  it("creates a group with its creator as organizer", async () => {
    const id = await createGroup(db, { userId: ME, input: { name: "Lions", kind: "team", area: "Bole" } });

    expect(await getGroupForMember(db, { groupId: id, userId: ME })).toMatchObject({
      id,
      name: "Lions",
      kind: "team",
      area: "Bole",
      createdBy: ME,
      role: "organizer",
      memberCount: 1,
    });
  });

  it("lists only the person's groups, by name, with their role and member count", async () => {
    const zebras = await createGroup(db, { userId: SOMEONE, input: { name: "zebras", kind: "club", area: "" } });
    await db.insert(groupMembers).values({ groupId: zebras, userId: ME });
    await createGroup(db, { userId: ME, input: { name: "Lions", kind: "team", area: "" } });
    await createGroup(db, { userId: SOMEONE, input: { name: "Not mine", kind: "pickup", area: "" } });

    const { items } = await listMyGroups(db, { userId: ME, page: 1 });
    expect(items.map((group) => [group.name, group.role, group.memberCount])).toEqual([
      ["Lions", "organizer", 1],
      ["zebras", "member", 2],
    ]);
  });

  it("pages through groups on the server", async () => {
    for (let index = 0; index < PAGE_SIZE + 1; index += 1) {
      await createGroup(db, { userId: ME, input: { name: `Group ${String(index).padStart(2, "0")}`, kind: "team", area: "" } });
    }
    const second = await listMyGroups(db, { userId: ME, page: 2 });
    expect(second.items.map((group) => group.name)).toEqual(["Group 20"]);
    expect(second.hasNextPage).toBe(false);
  });

  it("hides a group from people outside it and ignores malformed ids", async () => {
    const id = await createGroup(db, { userId: SOMEONE, input: { name: "Private", kind: "team", area: "" } });
    expect(await getGroupForMember(db, { groupId: id, userId: ME })).toBeNull();
    expect(await getGroupForMember(db, { groupId: "not-a-uuid", userId: ME })).toBeNull();
  });

  it("removes memberships with their group and refuses unknown kinds", async () => {
    const id = await createGroup(db, { userId: ME, input: { name: "Lions", kind: "team", area: "" } });
    await db.delete(groups);
    expect(await db.select().from(groupMembers)).toEqual([]);
    expect(id).toBeTruthy();

    await expect(
      db.insert(groups).values({ name: "Bad", kind: "league" as "team", createdBy: ME }),
    ).rejects.toThrow();
  });

  it("refuses to work without a person", async () => {
    await expect(listMyGroups(db, { userId: "", page: 1 })).rejects.toThrow(/signed-in person/);
    await expect(createGroup(db, { userId: "", input: { name: "x", kind: "team", area: "" } })).rejects.toThrow();
  });
});

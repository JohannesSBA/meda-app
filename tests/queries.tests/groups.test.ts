// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { groupMembers, groups } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { createGroup, getGroupForMember, listMyGroups, startGroup } from "@/lib/groups/queries";
import { PAGE_SIZE } from "@/lib/pagination";

const ME = "user-me";
const SOMEONE = "user-someone";

describe("groups in the database", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await addPeople(db, "user-me", "user-someone");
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

  describe("unique names (issue #77)", () => {
    const lions = { name: "Bole Lions", kind: "team" as const, area: "Bole" };

    it("refuses a name another group has, ignoring case and outer spaces", async () => {
      expect(await startGroup(db, { userId: ME, input: lions })).toMatchObject({ ok: true });
      expect(await startGroup(db, { userId: SOMEONE, input: { ...lions, name: "  bole LIONS " } })).toEqual({ ok: false, reason: "name-taken" });
      expect(await startGroup(db, { userId: SOMEONE, input: { ...lions, name: "Bole Lions FC" } })).toMatchObject({ ok: true });
      expect(await db.select().from(groups)).toHaveLength(2);
    });

    it("lets only one of two people starting the same name at once have it", async () => {
      const results = await Promise.all([
        startGroup(db, { userId: ME, input: lions }),
        startGroup(db, { userId: SOMEONE, input: { ...lions, name: "bole lions" } }),
      ]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, reason: "name-taken" }]);
      // The refused one left no organizer row behind.
      expect(await db.select().from(groupMembers)).toHaveLength(1);
    });

    it("still fails loudly on other database errors", async () => {
      await expect(startGroup(db, { userId: ME, input: { ...lions, kind: "not-a-kind" as never } })).rejects.toThrow();
    });
  });
});

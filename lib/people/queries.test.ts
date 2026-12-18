// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { userProfiles } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { contactsFor, namesFor, rememberPerson } from "@/lib/people/queries";

describe("people", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });

  beforeEach(async () => {
    await db.delete(userProfiles);
  });

  afterAll(async () => {
    await close();
  });

  it("remembers a name and updates it when it changes", async () => {
    await rememberPerson(db, { userId: "u1", name: " Abebe Bikila ", now: new Date("2026-12-18T09:00:00Z") });
    await rememberPerson(db, { userId: "u1", name: "Abebe B.", now: new Date("2026-12-18T10:00:00Z") });

    const [row] = await db.select().from(userProfiles);
    expect(row).toMatchObject({ userId: "u1", name: "Abebe B." });
    expect(row.updatedAt.toISOString()).toBe("2026-12-18T10:00:00.000Z");
  });

  it("leaves the row alone when the name is the same", async () => {
    await rememberPerson(db, { userId: "u1", name: "Abebe", now: new Date("2026-12-18T09:00:00Z") });
    await rememberPerson(db, { userId: "u1", name: "Abebe", now: new Date("2026-12-18T10:00:00Z") });

    const [row] = await db.select().from(userProfiles);
    expect(row.updatedAt.toISOString()).toBe("2026-12-18T09:00:00.000Z");
  });

  it("ignores a blank name and refuses a missing id", async () => {
    await rememberPerson(db, { userId: "u1", name: "   ", now: new Date() });
    expect(await db.select().from(userProfiles)).toHaveLength(0);
    await expect(rememberPerson(db, { userId: "", name: "x", now: new Date() })).rejects.toThrow(/needs the person's id/);
  });

  it("looks up names by id, leaving out people it hasn't seen", async () => {
    await rememberPerson(db, { userId: "u1", name: "Abebe", now: new Date() });
    await rememberPerson(db, { userId: "u2", name: "Tirunesh", now: new Date() });

    const names = await namesFor(db, ["u1", "u2", "u3", "u1"]);
    expect([...names.entries()].sort()).toEqual([
      ["u1", "Abebe"],
      ["u2", "Tirunesh"],
    ]);
    expect(await namesFor(db, [])).toEqual(new Map());
  });

  it("remembers an email when one is given, and keeps it when a later action has none", async () => {
    await rememberPerson(db, { userId: "e1", name: "Abebe", email: "abebe@example.com", now: new Date() });
    await rememberPerson(db, { userId: "e1", name: "Abebe B", now: new Date() });
    expect(await contactsFor(db, ["e1", "nobody"])).toEqual([{ userId: "e1", name: "Abebe B", email: "abebe@example.com" }]);

    await rememberPerson(db, { userId: "e1", name: "Abebe B", email: "new@example.com", now: new Date() });
    expect((await contactsFor(db, ["e1"]))[0].email).toBe("new@example.com");
    expect(await contactsFor(db, [])).toEqual([]);
  });
});

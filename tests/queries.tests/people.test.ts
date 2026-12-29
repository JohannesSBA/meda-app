// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { person } from "@/tests/support/test-people";
import { contactsFor, isPersonKnown, namesFor } from "@/lib/people/queries";

describe("people", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await db.insert(users).values([person("u1", "Abebe"), person("u2", "Tirunesh")]);
  });
  afterAll(() => close());

  it("looks up names by id, leaving out people with no account", async () => {
    const names = await namesFor(db, ["u1", "u2", "u3", "u1"]);
    expect([...names.entries()].sort()).toEqual([
      ["u1", "Abebe"],
      ["u2", "Tirunesh"],
    ]);
    expect(await namesFor(db, [])).toEqual(new Map());
  });

  it("looks up where to email people", async () => {
    expect(await contactsFor(db, ["u1", "nobody"])).toEqual([{ userId: "u1", name: "Abebe", email: "u1@example.com" }]);
    expect(await contactsFor(db, [])).toEqual([]);
  });

  it("knows who has an account", async () => {
    expect(await isPersonKnown(db, "u1")).toBe(true);
    expect(await isPersonKnown(db, "nobody")).toBe(false);
  });
});

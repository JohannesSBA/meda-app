// @vitest-environment node
import { readFileSync } from "node:fs";
import { asc, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { groups } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";

// Migration 0015 (issue #77) must build its unique index on databases that already hold groups
// with the same name. Replays it on such a database.
let db: Database;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

afterAll(async () => {
  await close();
});

it("renames later groups that share a name, oldest first, then enforces the rule", async () => {
  await db.execute(sql`drop index groups_name_unique_idx`);
  const day = (n: number) => new Date(Date.UTC(2026, 11, n));
  await db.insert(groups).values([
    { name: "Bole Lions", kind: "team", createdBy: "a", createdAt: day(1) },
    { name: " bole lions", kind: "team", createdBy: "b", createdAt: day(3) },
    { name: "BOLE LIONS", kind: "team", createdBy: "c", createdAt: day(2) },
    { name: "Kazanchis runners", kind: "pickup", createdBy: "d", createdAt: day(4) },
  ]);

  const statements = readFileSync("drizzle/0015_unique_group_names.sql", "utf8").split("--> statement-breakpoint");
  for (const statement of statements) await db.execute(sql.raw(statement));

  const rows = await db.select({ name: groups.name, by: groups.createdBy }).from(groups).orderBy(asc(groups.createdAt));
  expect(rows).toEqual([
    { name: "Bole Lions", by: "a" },
    { name: "BOLE LIONS (2)", by: "c" },
    { name: "bole lions (3)", by: "b" },
    { name: "Kazanchis runners", by: "d" },
  ]);
  await expect(db.insert(groups).values({ name: "bole lions ", kind: "team", createdBy: "e" })).rejects.toThrow();
});

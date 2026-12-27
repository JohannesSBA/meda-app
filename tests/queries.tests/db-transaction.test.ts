// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { events } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { createTestDb } from "@/tests/support/test-db";

/**
 * The contract data-access code relies on (docs/adr/0001-separate-rules-from-data.md): every
 * `Database` can run `transaction()`, and a query function given the transaction instead of
 * the database takes part in it.
 */
describe("Database transactions", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });

  afterAll(async () => {
    await close();
  });

  const insertEvent = (target: Database, title: string) =>
    target.insert(events).values({
      title,
      kind: "Pickup game",
      venue: "Pitch",
      area: "Bole",
      latitude: 9,
      longitude: 38.7,
      startsAt: new Date("2026-12-19T13:00:00Z"),
      durationMinutes: 60,
      priceSantim: 0,
      capacity: 10,
    });

  it("undoes everything when the work throws", async () => {
    await expect(
      db.transaction(async (tx) => {
        await insertEvent(tx, "rolled back");
        throw new Error("stop");
      }),
    ).rejects.toThrow("stop");
    expect(await db.select().from(events)).toHaveLength(0);
  });

  it("keeps everything when the work succeeds", async () => {
    await db.transaction(async (tx) => {
      await insertEvent(tx, "kept");
    });
    expect((await db.select().from(events)).map((row) => row.title)).toEqual(["kept"]);
  });
});

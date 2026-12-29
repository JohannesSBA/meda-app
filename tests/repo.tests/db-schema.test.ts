// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { asc, between, and } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { events, type NewEventRow } from "@/lib/db/schema";

// Runs the real migrations in `drizzle/` against an in-memory Postgres (PGlite),
// so these tests need no network and no database server.
const client = new PGlite();
const db = drizzle({ client, schema: { events } });

function sampleEvent(overrides: Partial<NewEventRow> = {}): NewEventRow {
  return {
    title: "Saturday 5-a-side",
    kind: "Pickup game",
    venue: "Bole community pitch",
    area: "Bole",
    latitude: 8.9935,
    longitude: 38.7861,
    startsAt: new Date("2026-12-19T13:00:00Z"),
    durationMinutes: 90,
    priceSantim: 15000,
    capacity: 10,
    ...overrides,
  };
}

/** Postgres reports a failed CHECK as the cause of Drizzle's query error. */
async function constraintViolated(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(Error);
  const cause = (error as Error).cause;
  expect(cause).toMatchObject({ code: "23514" });
  return (cause as { constraint?: string }).constraint ?? "";
}

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
});

beforeEach(async () => {
  await db.delete(events);
});

afterAll(async () => {
  await client.close();
});

describe("events table", () => {
  it("stores an event and fills in id and created_at", async () => {
    const [saved] = await db.insert(events).values(sampleEvent()).returning();

    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(saved.createdAt).toBeInstanceOf(Date);
    expect(saved.title).toBe("Saturday 5-a-side");
  });

  it("keeps start times as the same UTC instant", async () => {
    const startsAt = new Date("2026-12-19T04:00:00Z");
    await db.insert(events).values(sampleEvent({ startsAt }));

    const [saved] = await db.select().from(events);
    expect(saved.startsAt.toISOString()).toBe("2026-12-19T04:00:00.000Z");
  });

  it("finds only events inside a map's visible area", async () => {
    await db.insert(events).values([
      sampleEvent({ title: "Bole", latitude: 8.99, longitude: 38.79 }),
      sampleEvent({ title: "Kazanchis", latitude: 9.02, longitude: 38.77 }),
      sampleEvent({ title: "Hawassa", latitude: 7.06, longitude: 38.48 }),
    ]);

    const visible = await db
      .select({ title: events.title })
      .from(events)
      .where(and(between(events.latitude, 8.9, 9.1), between(events.longitude, 38.6, 38.9)))
      .orderBy(asc(events.title));

    expect(visible.map((event) => event.title)).toEqual(["Bole", "Kazanchis"]);
  });

  it.each([
    ["events_title_not_blank", { title: "   " }],
    ["events_duration_positive", { durationMinutes: 0 }],
    ["events_price_not_negative", { priceSantim: -1 }],
    ["events_capacity_positive", { capacity: 0 }],
    ["events_latitude_range", { latitude: 91 }],
    ["events_longitude_range", { longitude: -181 }],
  ] as const)("rejects rows that break %s", async (constraint, overrides) => {
    const violated = await constraintViolated(
      db.insert(events).values(sampleEvent(overrides)),
    );
    expect(violated).toBe(constraint);
  });
});

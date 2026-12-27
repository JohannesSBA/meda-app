// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { NO_FILTERS } from "@/lib/events/filters";
import { listEventsInArea } from "@/lib/events/queries";

const NOW = new Date("2026-12-18T09:00:00Z");
const ADDIS = { south: 8.9, west: 38.6, north: 9.1, east: 38.9 };

function at(title: string, latitude: number, longitude: number, overrides: Partial<NewEventRow> = {}): NewEventRow {
  return {
    title,
    kind: "5-a-side",
    venue: "Pitch",
    area: "Bole",
    latitude,
    longitude,
    startsAt: new Date("2026-12-19T13:00:00Z"),
    durationMinutes: 90,
    priceSantim: 0,
    capacity: 10,
    ...overrides,
  };
}

describe("listEventsInArea", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await addPeople(db, "a");
  });

  beforeEach(async () => {
    await db.delete(events);
  });

  afterAll(async () => {
    await close();
  });

  it("returns only upcoming events inside the area, soonest first, with spots taken", async () => {
    const [later, sooner] = await db
      .insert(events)
      .values([
        at("Later in Bole", 8.99, 38.78, { startsAt: new Date("2026-12-20T13:00:00Z") }),
        at("Sooner in Piassa", 9.03, 38.75),
        at("In Hawassa", 7.06, 38.47),
        at("Finished in Bole", 8.99, 38.78, { startsAt: new Date("2026-12-17T10:00:00Z") }),
        at("Cancelled in Bole", 8.99, 38.78, { cancelledAt: new Date("2026-12-17T10:00:00Z") }),
      ])
      .returning({ id: events.id });
    await db.insert(bookings).values({ eventId: later.id, userId: "a", spots: 4, status: "confirmed" });

    const found = await listEventsInArea(db, { bounds: ADDIS, now: NOW, limit: 50 });

    expect(found.map((event) => event.title)).toEqual(["Sooner in Piassa", "Later in Bole"]);
    expect(found.find((event) => event.id === later.id)?.spotsTaken).toBe(4);
    expect(found.find((event) => event.id === sooner.id)?.spotsTaken).toBe(0);
  });

  it("stops at the limit", async () => {
    await db.insert(events).values(Array.from({ length: 5 }, (_, index) => at(`Game ${index}`, 9, 38.75)));
    expect(await listEventsInArea(db, { bounds: ADDIS, now: NOW, limit: 3 })).toHaveLength(3);
    await expect(listEventsInArea(db, { bounds: ADDIS, now: NOW, limit: 0 })).rejects.toThrow(RangeError);
  });

  it("narrows the map by the same filters as the list", async () => {
    await db.insert(events).values([
      at("Free run", 9, 38.75, { kind: "Group run" }),
      at("Paid run", 9, 38.75, { kind: "Group run", priceSantim: 30000 }),
      at("Free game", 9, 38.75),
    ]);
    const found = await listEventsInArea(db, { bounds: ADDIS, now: NOW, limit: 50, filters: { ...NO_FILTERS, kind: { category: "running" }, price: "free" } });
    expect(found.map((event) => event.title)).toEqual(["Free run"]);
  });
});

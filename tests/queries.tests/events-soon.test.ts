// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bookings, events, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { listHappeningSoon } from "@/lib/events/queries";

const NOW = new Date("2026-12-18T09:00:00Z");
const ME = "me";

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
    organizerId: "host",
    ...overrides,
  };
}

describe("listHappeningSoon", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await addPeople(db, "a", "someone", "b", "me");
  });

  beforeEach(async () => {
    await db.delete(bookings);
    await db.delete(events);
  });

  afterAll(async () => {
    await close();
  });

  async function addEvent(overrides: Partial<NewEventRow> = {}): Promise<string> {
    const [row] = await db.insert(events).values(sampleEvent(overrides)).returning({ id: events.id });
    return row.id;
  }

  const titles = async (limit = 10) =>
    (await listHappeningSoon(db, { userId: ME, now: NOW, limit })).map((row) => row.event.title);

  it("lists bookable events soonest first, up to the limit", async () => {
    await addEvent({ title: "Later", startsAt: new Date("2026-12-22T13:00:00Z") });
    await addEvent({ title: "Sooner", startsAt: new Date("2026-12-19T13:00:00Z") });
    await addEvent({ title: "No host on record", organizerId: null, startsAt: new Date("2026-12-20T13:00:00Z") });
    expect(await titles()).toEqual(["Sooner", "No host on record", "Later"]);
    expect(await titles(1)).toEqual(["Sooner"]);
  });

  it("leaves out started, cancelled, full and own events, and ones already booked", async () => {
    await addEvent({ title: "Started", startsAt: new Date(NOW.getTime() - 60_000) });
    await addEvent({ title: "Cancelled", cancelledAt: NOW });
    await addEvent({ title: "Mine", organizerId: ME });
    const full = await addEvent({ title: "Full", capacity: 2 });
    await db.insert(bookings).values({ eventId: full, userId: "someone", spots: 2, status: "confirmed" });
    const booked = await addEvent({ title: "Booked" });
    await db.insert(bookings).values({ eventId: booked, userId: ME, spots: 1, status: "confirmed" });
    const expired = await addEvent({ title: "Expired hold" });
    await db.insert(bookings).values({
      eventId: expired,
      userId: ME,
      spots: 1,
      status: "pending",
      holdExpiresAt: new Date(NOW.getTime() - 1),
    });
    await addEvent({ title: "Open" });

    expect((await titles()).sort()).toEqual(["Expired hold", "Open"]);
  });

  it("counts spots taken from live bookings only", async () => {
    const id = await addEvent({ title: "Nearly full", capacity: 3 });
    await db.insert(bookings).values([
      { eventId: id, userId: "a", spots: 2, status: "confirmed" },
      { eventId: id, userId: "b", spots: 1, status: "cancelled" },
    ]);
    const [row] = await listHappeningSoon(db, { userId: ME, now: NOW, limit: 5 });
    expect(row.spotsTaken).toBe(2);
  });

  it("refuses a missing person or limit", async () => {
    await expect(listHappeningSoon(db, { userId: "", now: NOW, limit: 3 })).rejects.toThrow(/signed-in/);
    await expect(listHappeningSoon(db, { userId: ME, now: NOW, limit: 0 })).rejects.toThrow(RangeError);
  });
});

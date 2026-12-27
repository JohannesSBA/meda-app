// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, notifications, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { PENDING_HOLD_MINUTES } from "@/lib/bookings/rules";
import { endLapsedHolds } from "@/lib/bookings/expire";
import { reserveSpots } from "@/lib/bookings/reserve";
import { countHold } from "@/tests/support/test-limits";

const NOW = new Date("2026-12-18T10:00:00Z");
const minutes = (count: number) => new Date(NOW.getTime() + count * 60_000);
const paidGame: NewEventRow = {
  title: "Saturday 5-a-side",
  kind: "5-a-side",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date("2026-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15000,
  capacity: 4,
  organizerId: "host",
};

describe("endLapsedHolds", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb({ enableChapa: true, openPublicSide: true }));
    await addPeople(db, "a", "lapsed", "b", "still-held", "paid", "old-pending");
  });
  beforeEach(async () => {
    await db.delete(notifications);
    await db.delete(bookings);
    await db.delete(events);
  });
  afterAll(async () => {
    await close();
  });

  async function addEvent(overrides: Partial<NewEventRow> = {}): Promise<string> {
    const [{ id }] = await db.insert(events).values({ ...paidGame, ...overrides }).returning({ id: events.id });
    return id;
  }

  const statusOf = async (userId: string) => (await db.select().from(bookings).where(eq(bookings.userId, userId)))[0];

  it("ends only holds that lapsed, tells each guest once, and lets them book again", async () => {
    const eventId = await addEvent();
    await db.insert(bookings).values([
      { eventId, userId: "lapsed", spots: 2, status: "pending", holdExpiresAt: minutes(-1) },
      { eventId, userId: "still-held", spots: 1, status: "pending", holdExpiresAt: minutes(5) },
      { eventId, userId: "paid", spots: 1, status: "confirmed" },
      { eventId, userId: "old-pending", spots: 1, status: "pending", holdExpiresAt: null },
    ]);

    expect(await endLapsedHolds(db, { now: NOW })).toEqual({ events: 1, holds: 1 });

    expect(await statusOf("lapsed")).toMatchObject({ status: "cancelled", cancelledAt: minutes(-1), updatedAt: NOW });
    expect(await statusOf("still-held")).toMatchObject({ status: "pending" });
    expect(await statusOf("paid")).toMatchObject({ status: "confirmed" });
    expect(await statusOf("old-pending")).toMatchObject({ status: "pending" });
    expect(await db.select({ userId: notifications.userId, kind: notifications.kind, eventId: notifications.eventId }).from(notifications)).toEqual([
      { userId: "lapsed", kind: "hold_expired", eventId },
    ]);

    // Running again changes nothing and tells nobody twice.
    expect(await endLapsedHolds(db, { now: minutes(1) })).toEqual({ events: 0, holds: 0 });
    expect(await db.select().from(notifications)).toHaveLength(1);

    const again = await reserveSpots(db, { countHold, eventId, user: { id: "lapsed" }, spots: 1, now: minutes(2) });
    expect(again).toMatchObject({ ok: true, status: "pending", holdExpiresAt: minutes(2 + PENDING_HOLD_MINUTES) });
  });

  it("ends holds on a cancelled event without a second message about it", async () => {
    const eventId = await addEvent({ cancelledAt: minutes(-30) });
    await db.insert(bookings).values({ eventId, userId: "lapsed", spots: 1, status: "pending", holdExpiresAt: minutes(-20) });

    expect(await endLapsedHolds(db, { now: NOW })).toEqual({ events: 1, holds: 1 });
    expect(await statusOf("lapsed")).toMatchObject({ status: "cancelled" });
    expect(await db.select().from(notifications)).toEqual([]);
  });

  it("handles a limited number of events per run, oldest lapse first, and the next run the rest", async () => {
    const [later, sooner] = [await addEvent({ title: "Later" }), await addEvent({ title: "Sooner" })];
    await db.insert(bookings).values([
      { eventId: later, userId: "a", spots: 1, status: "pending", holdExpiresAt: minutes(-1) },
      { eventId: sooner, userId: "b", spots: 1, status: "pending", holdExpiresAt: minutes(-10) },
    ]);

    expect(await endLapsedHolds(db, { now: NOW, limit: 1 })).toEqual({ events: 1, holds: 1 });
    expect(await statusOf("b")).toMatchObject({ status: "cancelled" });
    expect(await statusOf("a")).toMatchObject({ status: "pending" });
    expect(await endLapsedHolds(db, { now: NOW, limit: 1 })).toEqual({ events: 1, holds: 1 });
    expect(await statusOf("a")).toMatchObject({ status: "cancelled" });
    await expect(endLapsedHolds(db, { now: NOW, limit: 0 })).rejects.toThrow(RangeError);
  });

  it("never ends the same hold twice when two runs overlap", async () => {
    const eventId = await addEvent();
    await db.insert(bookings).values({ eventId, userId: "lapsed", spots: 1, status: "pending", holdExpiresAt: minutes(-1) });

    const [first, second] = await Promise.all([endLapsedHolds(db, { now: NOW }), endLapsedHolds(db, { now: NOW })]);
    expect(first.holds + second.holds).toBe(1);
    expect(await db.select().from(notifications)).toHaveLength(1);
  });
});

// @vitest-environment node
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, groupMembers, notifications, payments, users, type NewEventRow } from "@/lib/db/schema";
import { createGroup } from "@/lib/groups/queries";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { isLiveBooking, PENDING_HOLD_MINUTES } from "@/lib/bookings/rules";
import { liveBookingSql, liveSpotsTaken } from "@/lib/bookings/queries";
import { cancelSpots, reserveSpots } from "@/lib/bookings/reserve";
import { countHold } from "@/tests/support/test-limits";

const now = new Date("2026-12-18T10:00:00Z");
const game: NewEventRow = {
  title: "Saturday 5-a-side",
  kind: "5-a-side",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date("2026-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 0,
  capacity: 4,
  organizerId: "host",
};
const guest = { id: "guest", name: "Tirunesh Dibaba" };

describe("reserveSpots and cancelSpots", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb({ enableChapa: true, openPublicSide: true }));
  });
  beforeEach(async () => {
    await db.delete(payments);
    await db.delete(notifications);
    await db.delete(bookings);
    await db.delete(events);
    await db.delete(users);
    await addPeople(db, "a", "confirmed", "guest", "host", "b", "cancelled", "c", "pending-open", "pending-expired", "pending-exact", "pending-legacy");
  });
  afterAll(async () => {
    await close();
  });

  async function addEvent(overrides: Partial<NewEventRow> = {}): Promise<string> {
    const [{ id }] = await db.insert(events).values({ ...game, ...overrides }).returning({ id: events.id });
    return id;
  }

  it("confirms a free booking and notifies the guest", async () => {
    const eventId = await addEvent();

    const result = await reserveSpots(db, { countHold, eventId, user: guest, spots: 2, now });

    expect(result).toMatchObject({ ok: true, status: "confirmed", holdExpiresAt: null, totalSantim: 0 });
    const [row] = await db.select().from(bookings).where(eq(bookings.eventId, eventId));
    expect(row).toMatchObject({ userId: "guest", spots: 2, status: "confirmed" });
    expect(await db.select({ kind: notifications.kind, userId: notifications.userId }).from(notifications)).toEqual([
      { kind: "booking_confirmed", userId: "guest" },
    ]);
  });

  it("lets one person hold spots at three paid events, even at the same moment, but not a fourth", async () => {
    const eventIds = await Promise.all(Array.from({ length: 5 }, () => addEvent({ priceSantim: 15000 })));
    const results = await Promise.all(eventIds.slice(0, 4).map((eventId) => reserveSpots(db, { countHold, eventId, user: guest, spots: 1, now })));
    expect(results.filter(({ ok }) => ok)).toHaveLength(3);
    expect(results.find(({ ok }) => !ok)).toEqual({ ok: false, reason: "too-many-holds" });

    // Free events, other people and a hold that ended don't count.
    expect(await reserveSpots(db, { countHold, eventId: await addEvent(), user: guest, spots: 1, now })).toMatchObject({ ok: true });
    expect(await reserveSpots(db, { countHold, eventId: eventIds[4], user: { id: "a" }, spots: 1, now })).toMatchObject({ ok: true });
    const later = new Date(now.getTime() + PENDING_HOLD_MINUTES * 60_000);
    expect(await reserveSpots(db, { countHold, eventId: eventIds[4], user: guest, spots: 1, now: later })).toMatchObject({ ok: true });
  });

  it("counts a hold only for spots that would be held, and holds nothing once refused", async () => {
    const eventId = await addEvent({ priceSantim: 15000, capacity: 2 });
    const refuse = vi.fn(async () => ({ ok: false, waitMinutes: 90 }) as const);
    expect(await reserveSpots(db, { countHold: refuse, eventId, user: guest, spots: 3, now })).toMatchObject({ reason: "not-enough-spots" });
    await reserveSpots(db, { countHold: refuse, eventId: await addEvent(), user: guest, spots: 1, now });
    expect(refuse).not.toHaveBeenCalled();
    expect(await reserveSpots(db, { countHold: refuse, eventId, user: guest, spots: 1, now })).toEqual({ ok: false, reason: "too-many-tries", waitMinutes: 90 });
    expect(refuse).toHaveBeenCalledWith(expect.anything(), { userId: "guest", eventId, now });
    expect(await liveSpotsTaken(db, { eventId, now })).toBe(0);
  });

  it("holds paid spots as pending for the hold window, without a notification yet", async () => {
    const eventId = await addEvent({ priceSantim: 15000 });

    const result = await reserveSpots(db, { countHold, eventId, user: guest, spots: 3, now });

    expect(result).toMatchObject({
      ok: true,
      status: "pending",
      holdExpiresAt: new Date(now.getTime() + PENDING_HOLD_MINUTES * 60_000),
      totalSantim: 45000,
    });
    expect(await db.select().from(notifications)).toEqual([]);
  });

  it("refuses more spots than are left, counting other people's live bookings only", async () => {
    const eventId = await addEvent();
    await db.insert(bookings).values([
      { eventId, userId: "a", spots: 2, status: "confirmed" },
      { eventId, userId: "b", spots: 1, status: "cancelled" },
      { eventId, userId: "c", spots: 1, status: "pending", holdExpiresAt: new Date(now.getTime() - 1) },
    ]);

    expect(await reserveSpots(db, { countHold, eventId, user: guest, spots: 3, now })).toEqual({
      ok: false,
      reason: "not-enough-spots",
      spotsLeft: 2,
    });
    expect(await reserveSpots(db, { countHold, eventId, user: guest, spots: 2, now })).toMatchObject({ ok: true });
  });

  it("refuses a second live booking, the host, a started event and unknown ids", async () => {
    const eventId = await addEvent();
    await reserveSpots(db, { countHold, eventId, user: guest, spots: 1, now });

    expect(await reserveSpots(db, { countHold, eventId, user: guest, spots: 1, now })).toEqual({ ok: false, reason: "already-booked" });
    expect(await reserveSpots(db, { countHold, eventId, user: { id: "host" }, spots: 1, now })).toEqual({
      ok: false,
      reason: "host",
    });
    expect(await reserveSpots(db, { countHold, eventId, user: guest, spots: 1, now: game.startsAt as Date })).toMatchObject({
      ok: false,
    });
    expect(await reserveSpots(db, { countHold, eventId: "not-an-id", user: guest, spots: 1, now })).toEqual({ ok: false, reason: "not-found" });
    expect(
      await reserveSpots(db, { countHold, eventId: "00000000-0000-4000-8000-000000000000", user: guest, spots: 1, now }),
    ).toEqual({ ok: false, reason: "not-found" });
  });

  it("refuses cancelled events, and lets only group members book a members-only game", async () => {
    const cancelled = await addEvent({ priceSantim: 0, cancelledAt: now });
    expect(await reserveSpots(db, { countHold, eventId: cancelled, user: guest, spots: 1, now })).toEqual({ ok: false, reason: "cancelled" });

    const groupId = await createGroup(db, { userId: "host", input: { name: "Bole Lions", kind: "team", area: "" } });
    const game = await addEvent({ priceSantim: 0, groupId, membersOnly: true });
    expect(await reserveSpots(db, { countHold, eventId: game, user: guest, spots: 1, now })).toEqual({ ok: false, reason: "members-only" });
    await db.insert(groupMembers).values({ groupId, userId: guest.id });
    expect(await reserveSpots(db, { countHold, eventId: game, user: guest, spots: 1, now })).toMatchObject({ ok: true, status: "confirmed" });
  });

  it("cancels a booking, frees its spots and lets the person book again", async () => {
    const eventId = await addEvent();
    await reserveSpots(db, { countHold, eventId, user: guest, spots: 4, now });

    expect(await cancelSpots(db, { eventId, userId: "guest", now })).toEqual({ ok: true, refundDue: [] });
    const [row] = await db.select().from(bookings).where(and(eq(bookings.eventId, eventId), eq(bookings.userId, "guest")));
    expect(row).toMatchObject({ status: "cancelled", cancelledAt: now });
    expect(await liveSpotsTaken(db, { eventId, now })).toBe(0);

    expect(await cancelSpots(db, { eventId, userId: "guest", now })).toEqual({ ok: false, reason: "no-booking" });
    expect(await reserveSpots(db, { countHold, eventId, user: guest, spots: 1, now })).toMatchObject({ ok: true, status: "confirmed" });
    expect(await db.select().from(bookings)).toHaveLength(1);
  });

  it("marks a paid booking's payment as owed back when it is cancelled", async () => {
    const eventId = await addEvent({ priceSantim: 15000 });
    const reserved = await reserveSpots(db, { countHold, eventId, user: guest, spots: 1, now });
    if (!reserved.ok) throw new Error("expected a booking");
    await db.insert(payments).values({
      txRef: "meda-0123456789abcdef0123456789abcdef",
      bookingId: reserved.bookingId,
      eventId,
      userId: "guest",
      amountSantim: 15000,
      spots: 1,
      status: "paid",
    });
    await db.update(bookings).set({ status: "confirmed", holdExpiresAt: null });

    expect(await cancelSpots(db, { eventId, userId: "guest", now })).toEqual({
      ok: true,
      refundDue: ["meda-0123456789abcdef0123456789abcdef"],
    });
    expect((await db.select().from(payments))[0].status).toBe("refund_due");
  });

  it("refuses to book an event the host has cancelled, even from a form opened before", async () => {
    const eventId = await addEvent({ cancelledAt: now });
    expect(await reserveSpots(db, { countHold, eventId, user: guest, spots: 1, now })).toEqual({ ok: false, reason: "cancelled" });
    expect(await db.select().from(bookings)).toHaveLength(0);
  });

  it("refuses to cancel once the event has started", async () => {
    const eventId = await addEvent();
    await reserveSpots(db, { countHold, eventId, user: guest, spots: 1, now });

    expect(await cancelSpots(db, { eventId, userId: "guest", now: game.startsAt as Date })).toEqual({
      ok: false,
      reason: "started",
    });
  });

  it("refuses to cancel a booking whose guest was already checked in, so the ticket can't be reused", async () => {
    const eventId = await addEvent();
    await reserveSpots(db, { countHold, eventId, user: guest, spots: 2, now });
    await db.update(bookings).set({ checkedInAt: now });

    expect(await cancelSpots(db, { eventId, userId: "guest", now })).toEqual({ ok: false, reason: "checked-in" });
    const [row] = await db.select().from(bookings);
    expect(row).toMatchObject({ status: "confirmed", checkedInAt: now });
    expect(await liveSpotsTaken(db, { eventId, now })).toBe(2);
  });

  it("liveBookingSql agrees with isLiveBooking", async () => {
    const eventId = await addEvent({ capacity: 50 });
    const cases = [
      { userId: "confirmed", status: "confirmed", holdExpiresAt: null },
      { userId: "cancelled", status: "cancelled", holdExpiresAt: null },
      { userId: "pending-open", status: "pending", holdExpiresAt: new Date(now.getTime() + 60_000) },
      { userId: "pending-expired", status: "pending", holdExpiresAt: new Date(now.getTime() - 60_000) },
      { userId: "pending-exact", status: "pending", holdExpiresAt: now },
      { userId: "pending-legacy", status: "pending", holdExpiresAt: null },
    ] as const;
    await db.insert(bookings).values(cases.map((c) => ({ ...c, eventId, spots: 1 })));

    const rows = await db
      .select({ userId: bookings.userId, live: liveBookingSql("bookings", now) })
      .from(bookings)
      .where(eq(bookings.eventId, eventId));

    for (const c of cases) {
      expect(rows.find((row) => row.userId === c.userId)?.live, c.userId).toBe(isLiveBooking(c, now));
    }
  });
});

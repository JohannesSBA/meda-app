// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, hostMessages, hostPayoutAccounts, notifications, payments, users, type NewEventRow } from "@/lib/db/schema";
import { addPeople, person } from "@/tests/support/test-people";
import { acceptHostTerms } from "@/lib/hosts/queries";
import { createTestDb } from "@/tests/support/test-db";
import { cancelHostedEvent, editHostedEvent, latestHostMessages, listAttendees, postHostMessage } from "@/lib/events/manage";
import type { NewEventInput } from "@/lib/events/new-event";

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
  priceSantim: 15000,
  capacity: 10,
  organizerId: "host",
};
const input = (overrides: Partial<NewEventInput> = {}): NewEventInput => ({
  title: game.title,
  kind: "5-a-side",
  venue: game.venue,
  area: game.area,
  latitude: game.latitude,
  longitude: game.longitude,
  startsAt: game.startsAt as Date,
  durationMinutes: 90,
  priceSantim: 15000,
  capacity: 10,
  ...overrides,
});

describe("host manage", () => {
  let db: Database;
  let close: () => Promise<void>;
  let eventId: string;
  let paidBooking: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb({ enableChapa: true }));
  });
  beforeEach(async () => {
    await db.delete(hostMessages);
    await db.delete(payments);
    await db.delete(notifications);
    await db.delete(bookings);
    await db.delete(events);
    await db.delete(users);
    await addPeople(db, "paid", "held", "gone", "host");
    await db.delete(hostPayoutAccounts);
    [{ id: eventId }] = await db.insert(events).values(game).returning({ id: events.id });
    const rows = await db
      .insert(bookings)
      .values([
        { eventId, userId: "paid", spots: 2, status: "confirmed" },
        { eventId, userId: "held", spots: 1, status: "pending", holdExpiresAt: new Date(now.getTime() + 60_000) },
        { eventId, userId: "gone", spots: 3, status: "cancelled" },
      ])
      .returning({ id: bookings.id, userId: bookings.userId });
    paidBooking = rows.find((row) => row.userId === "paid")!.id;
    await db.insert(payments).values({ txRef: "meda-paid", bookingId: paidBooking, eventId, userId: "paid", amountSantim: 30000, spots: 2, status: "paid" });
    await addPeople(db, person("paid", "Abebe"), person("held", "Tirunesh"));
  });
  afterAll(async () => {
    await close();
  });

  it("renames without notifying, and notifies everyone holding spots when the time changes", async () => {
    expect(await editHostedEvent(db, { eventId, hostId: "host", input: input({ title: "Renamed" }), now })).toEqual({ ok: true, notifiedGuestIds: [], inReview: [] });
    const moved = await editHostedEvent(db, { eventId, hostId: "host", input: input({ startsAt: new Date("2026-12-19T15:00:00Z") }), now });
    // A guest had paid, so the move also sends the event to an admin (issue #86).
    expect(moved).toEqual({ ok: true, notifiedGuestIds: expect.arrayContaining(["paid", "held"]), inReview: ["changed-after-sales"] });
    const sent = await db.select({ userId: notifications.userId, kind: notifications.kind }).from(notifications);
    expect(sent).toEqual(
      expect.arrayContaining([
        { userId: "paid", kind: "event_changed" },
        { userId: "held", kind: "event_changed" },
        { userId: "host", kind: "event_in_review" },
      ]),
    );
    expect(sent).toHaveLength(3);
    expect((await db.select().from(events))[0]).toMatchObject({
      title: "Saturday 5-a-side",
      startsAt: new Date("2026-12-19T15:00:00Z"),
      reviewHeldAt: now,
      reviewFlags: ["changed-after-sales"],
    });
  });

  it("checks the host may sell more only when an edit adds spots (issue #83)", async () => {
    // No host terms or payout account: renaming is fine, adding spots to the paid event isn't.
    expect(await editHostedEvent(db, { eventId, hostId: "host", input: input({ title: "Renamed" }), now })).toMatchObject({ ok: true });
    expect(await editHostedEvent(db, { eventId, hostId: "host", input: input({ capacity: 20 }), now })).toMatchObject({
      ok: false,
      errors: { priceEtb: expect.stringMatching(/accept Meda's host terms/) },
    });
    await addPeople(db, person("host", "Haile Gebrselassie"));
    await acceptHostTerms(db, { userId: "host", now });
    await db.insert(hostPayoutAccounts).values({ userId: "host", chapaSubaccountId: "sub-1", bankCode: "946", bankName: "CBE", accountName: "HAILE GEBRSELASSIE", accountLast4: "1234" });
    // Its own 10 spots don't count twice: 50 in all is fine, 51 is over.
    expect(await editHostedEvent(db, { eventId, hostId: "host", input: input({ capacity: 50 }), now })).toMatchObject({ ok: true });
    expect(await editHostedEvent(db, { eventId, hostId: "host", input: input({ capacity: 51 }), now })).toMatchObject({ ok: false, errors: { capacity: expect.any(String) } });
  });

  it("refuses other people, capacity below held spots and a new price after bookings", async () => {
    expect(await editHostedEvent(db, { eventId, hostId: "someone", input: input(), now })).toEqual({ ok: false, reason: "not-host" });
    expect(await editHostedEvent(db, { eventId, hostId: "host", input: input({ capacity: 2, priceSantim: 100 }), now })).toMatchObject({
      ok: false,
      errors: { capacity: expect.stringContaining("3"), priceEtb: expect.any(String) },
    });
  });

  it("cancels the event and its live bookings, notifies guests and flags paid ones for refund", async () => {
    const result = await cancelHostedEvent(db, { eventId, hostId: "host", now });
    expect(result).toEqual({ ok: true, cancelledGuestIds: expect.arrayContaining(["paid", "held"]), paidGuestIds: ["paid"], refundDue: ["meda-paid"] });
    expect((await db.select().from(events))[0].cancelledAt).toEqual(now);
    expect((await db.select({ status: bookings.status }).from(bookings)).every((row) => row.status === "cancelled")).toBe(true);
    expect((await db.select().from(payments).where(eq(payments.txRef, "meda-paid")))[0].status).toBe("refund_due");
    expect(await db.select({ kind: notifications.kind }).from(notifications)).toEqual([{ kind: "event_cancelled" }, { kind: "event_cancelled" }]);
    expect(await cancelHostedEvent(db, { eventId, hostId: "host", now })).toEqual({ ok: false, reason: "cancelled" });
    expect(await editHostedEvent(db, { eventId, hostId: "host", input: input(), now })).toEqual({ ok: false, reason: "cancelled" });
  });

  it("saves a host's message and notifies each person holding spots, not cancelled guests", async () => {
    const result = await postHostMessage(db, { eventId, hostId: "host", body: "Bring a dark shirt", now });
    expect(result).toEqual({ ok: true, guestIds: expect.arrayContaining(["paid", "held"]) });
    expect(result.ok && result.guestIds).toHaveLength(2);
    expect(await db.select({ userId: notifications.userId, kind: notifications.kind }).from(notifications).orderBy(notifications.userId)).toEqual([
      { userId: "held", kind: "host_message" },
      { userId: "paid", kind: "host_message" },
    ]);
    expect(await db.select({ hostId: hostMessages.hostId, body: hostMessages.body, createdAt: hostMessages.createdAt }).from(hostMessages)).toEqual([
      { hostId: "host", body: "Bring a dark shirt", createdAt: now },
    ]);
  });

  it("refuses a message from anyone but the host, saving and notifying nothing", async () => {
    expect(await postHostMessage(db, { eventId, hostId: "paid", body: "hi", now })).toEqual({ ok: false, reason: "not-host" });
    expect(await postHostMessage(db, { eventId: "not-a-uuid", hostId: "host", body: "hi", now })).toEqual({ ok: false, reason: "not-host" });
    expect(await db.select().from(hostMessages)).toEqual([]);
    expect(await db.select().from(notifications)).toEqual([]);
  });

  it("lists the host's latest messages first, three at most", async () => {
    for (const minute of [1, 2, 3, 4]) {
      await postHostMessage(db, { eventId, hostId: "host", body: `Note ${minute}`, now: new Date(now.getTime() + minute * 60_000) });
    }
    expect((await latestHostMessages(db, eventId)).map((row) => row.body)).toEqual(["Note 4", "Note 3", "Note 2"]);
    expect(await latestHostMessages(db, "not-a-uuid")).toEqual([]);
  });

  it("lists attendees with status, paid and checked in, cancelled last", async () => {
    const list = await listAttendees(db, eventId);
    expect(list.map((row) => [row.name, row.status, row.paid])).toEqual([
      ["Abebe", "confirmed", true],
      ["Tirunesh", "pending", false],
      ["gone", "cancelled", false],
    ]);
  });
});

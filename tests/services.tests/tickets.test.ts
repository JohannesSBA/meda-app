// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, users, type NewEventRow } from "@/lib/db/schema";
import { hashTicketCode } from "@/lib/tickets/offline";
import { guestAtDoor } from "@/tests/support/test-arrival";
import { addPeople, person } from "@/tests/support/test-people";
import { createTestDb } from "@/tests/support/test-db";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.stubEnv("TICKET_SIGNING_SECRET", "a-ticket-secret-that-is-long-enough-123");

const { checkInGuest, loadCheckInList, loadTicket } = await import("@/lib/tickets/service");
const { ticketCode } = await import("@/lib/tickets/codes");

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
  capacity: 10,
  organizerId: "host",
};
const now = new Date("2026-12-19T12:50:00Z");

describe("tickets service", () => {
  let eventId: string;
  let otherEventId: string;
  let bookingId: string;
  let pendingId: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(async () => {
    await db.delete(bookings);
    await db.delete(events);
    await db.delete(users);
    await addPeople(db, "guest", "late");
    [{ id: eventId }, { id: otherEventId }] = await db.insert(events).values([game, { ...game, title: "Other" }]).returning({ id: events.id });
    [{ id: bookingId }, { id: pendingId }] = await db
      .insert(bookings)
      .values([
        { eventId, userId: "guest", spots: 2, status: "confirmed" },
        { eventId, userId: "late", spots: 1, status: "pending" },
      ])
      .returning({ id: bookings.id });
    await addPeople(db, person("guest", "Tirunesh Dibaba"));
  });
  afterAll(async () => {
    await close();
  });

  it("draws the guest's ticket as an SVG QR code of a signed code", async () => {
    const ticket = await loadTicket({ userId: "guest", bookingId });
    expect(ticket?.code).toBe(ticketCode(bookingId));
    expect(ticket?.qrSvg).toMatch(/^<svg[\s\S]*<\/svg>\s*$/);
    expect(await loadTicket({ userId: "someone-else", bookingId })).toBeNull();
  });

  it("gives the host, and only the host, the guest list with counts", async () => {
    expect(await loadCheckInList({ hostId: "guest", eventId, now })).toBeNull();
    expect(await loadCheckInList({ hostId: "host", eventId, now })).toMatchObject({
      eventTitle: "Saturday 5-a-side",
      endsAt: new Date("2026-12-19T14:30:00Z"),
      guests: [{ bookingId, name: "Tirunesh Dibaba", spots: 2, checkedInAt: null }],
      problems: [],
    });
  });

  it("checks a guest in by scanned code, then reports a second scan as already used", async () => {
    const first = await checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ code: ticketCode(bookingId) }), now });
    expect(first).toEqual({ ok: true, name: "Tirunesh Dibaba", spots: 2, alreadyAt: null });

    const again = await checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ bookingId }), now: new Date(now.getTime() + 60_000) });
    expect(again).toEqual({ ok: true, name: "Tirunesh Dibaba", spots: 2, alreadyAt: now });
    expect(await loadCheckInList({ hostId: "host", eventId, now })).toMatchObject({ guests: [{ checkedInAt: now }], problems: [] });
  });

  it("admits a ticket once when two devices scan it at the same moment", async () => {
    const later = new Date(now.getTime() + 1_000);
    const results = await Promise.all([
      checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ code: ticketCode(bookingId) }), now }),
      checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ bookingId }), now: later }),
    ]);
    const admitted = results.filter((result) => result.ok && result.alreadyAt === null);
    expect(admitted).toHaveLength(1);
    expect(results.filter((result) => result.ok && result.alreadyAt !== null)).toHaveLength(1);
  });

  it("doesn't admit a booking the guest cancelled after the host's screen loaded it", async () => {
    const { cancelSpots } = await import("@/lib/bookings/reserve");
    const [scan, cancel] = await Promise.all([
      checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ bookingId }), now }),
      cancelSpots(db, { eventId, userId: "guest", now }),
    ]);
    // Whichever lands first wins; never both.
    expect(scan.ok && cancel.ok).toBe(false);
    const [row] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
    expect(row.status === "cancelled" && row.checkedInAt !== null).toBe(false);
  });

  it("refuses non-hosts, forged codes, other events' tickets and unconfirmed bookings", async () => {
    expect(await checkInGuest({ hostId: "guest", eventId, arrival: guestAtDoor({ bookingId }), now })).toEqual({ ok: false, reason: "not-host" });
    expect(await checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ code: "T1.nope" }), now })).toEqual({ ok: false, reason: "bad-code" });
    expect(await checkInGuest({ hostId: "host", eventId: otherEventId, arrival: guestAtDoor({ code: ticketCode(bookingId) }), now })).toEqual({
      ok: false,
      reason: "other-event",
    });
    expect(await checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ bookingId: pendingId }), now })).toEqual({ ok: false, reason: "not-confirmed" });
  });

  describe("arrivals from a phone that had no internet (MED-91)", () => {
    const code = () => ticketCode(bookingId);
    const listed = async () => (await loadCheckInList({ hostId: "host", eventId, now }))!;
    const minutesAgo = (minutes: number) => ({ agoMs: minutes * 60_000, admitted: true });

    it("gives the phone what it recognizes a ticket by, never the ticket's code", async () => {
      const [guest] = (await listed()).guests;
      expect(guest.hash).toBe(await hashTicketCode(code()));
      expect(JSON.stringify(await listed())).not.toContain(code().split(".")[2]);
    });

    it("keeps the time they came, not when the phone sent it", async () => {
      await checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ bookingId }, minutesAgo(20)), now });
      expect((await listed()).guests[0].checkedInAt).toEqual(new Date("2026-12-19T12:30:00Z"));
    });

    it("changes nothing when the same arrival is sent again", async () => {
      const once = guestAtDoor({ bookingId }, minutesAgo(5));
      const first = await checkInGuest({ hostId: "host", eventId, arrival: once, now });
      const later = await checkInGuest({ hostId: "host", eventId, arrival: { ...once, agoMs: once.agoMs + 60_000 }, now: new Date(now.getTime() + 60_000) });
      expect(first).toMatchObject({ ok: true, alreadyAt: null });
      expect(later).toEqual(first);
      expect(await listed()).toMatchObject({ guests: [{ checkedInAt: new Date("2026-12-19T12:45:00Z") }], problems: [] });
    });

    it("lists a ticket two phones let in, once, and keeps the first entry", async () => {
      await checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ code: code() }), now });
      const second = guestAtDoor({ code: code() }, minutesAgo(10));
      for (let time = 0; time < 2; time++) await checkInGuest({ hostId: "host", eventId, arrival: second, now });
      expect(await listed()).toMatchObject({
        guests: [{ checkedInAt: now }],
        problems: [{ id: second.id, reason: "already-in", name: "Tirunesh Dibaba", arrivedAt: new Date("2026-12-19T12:40:00Z"), checkedInAt: now }],
      });
    });

    it("lets a late booking in without listing it", async () => {
      expect(await checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ code: code() }, minutesAgo(1)), now })).toMatchObject({ ok: true, alreadyAt: null });
      expect((await listed()).problems).toEqual([]);
    });

    it("lists tickets that weren't good, without naming another event's guest", async () => {
      const [{ id: elsewhere }] = await db.insert(bookings).values({ eventId: otherEventId, userId: "guest", spots: 1, status: "confirmed" }).returning({ id: bookings.id });
      const bad: [Parameters<typeof guestAtDoor>[0], number][] = [[{ bookingId: pendingId }, 4], [{ code: ticketCode(elsewhere) }, 3], [{ code: ticketCode(randomUUID()) }, 2], [{ code: "nope" }, 1]];
      for (const [ticket, minutes] of bad) await checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor(ticket, minutesAgo(minutes)), now });
      expect((await listed()).problems).toMatchObject([
        { reason: "not-confirmed", checkedInAt: null },
        { reason: "other-event", name: null },
        { reason: "not-found", name: null },
        { reason: "bad-code", name: null },
      ]);
    });

    it("lists nothing when the guest was turned away, or when the sender doesn't run the event", async () => {
      await checkInGuest({ hostId: "host", eventId, arrival: guestAtDoor({ code: "nope" }), now });
      await checkInGuest({ hostId: "guest", eventId, arrival: guestAtDoor({ code: "nope" }, minutesAgo(1)), now });
      expect((await listed()).problems).toEqual([]);
    });
  });
});

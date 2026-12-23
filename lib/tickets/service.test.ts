// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, users, type NewEventRow } from "@/lib/db/schema";
import { addPeople, person } from "@/lib/db/test-people";
import { createTestDb } from "@/lib/db/test-db";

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
      booked: 2,
      arrived: 0,
      guests: [{ bookingId, name: "Tirunesh Dibaba", spots: 2, checkedInAt: null }],
    });
  });

  it("checks a guest in by scanned code, then reports a second scan as already used", async () => {
    const first = await checkInGuest({ hostId: "host", eventId, ticket: { code: ticketCode(bookingId) }, now });
    expect(first).toEqual({ ok: true, name: "Tirunesh Dibaba", spots: 2, alreadyAt: null });

    const again = await checkInGuest({ hostId: "host", eventId, ticket: { bookingId }, now: new Date(now.getTime() + 60_000) });
    expect(again).toEqual({ ok: true, name: "Tirunesh Dibaba", spots: 2, alreadyAt: now });
    expect(await loadCheckInList({ hostId: "host", eventId, now })).toMatchObject({ booked: 2, arrived: 2 });
  });

  it("admits a ticket once when two devices scan it at the same moment", async () => {
    const later = new Date(now.getTime() + 1_000);
    const results = await Promise.all([
      checkInGuest({ hostId: "host", eventId, ticket: { code: ticketCode(bookingId) }, now }),
      checkInGuest({ hostId: "host", eventId, ticket: { bookingId }, now: later }),
    ]);
    const admitted = results.filter((result) => result.ok && result.alreadyAt === null);
    expect(admitted).toHaveLength(1);
    expect(results.filter((result) => result.ok && result.alreadyAt !== null)).toHaveLength(1);
  });

  it("doesn't admit a booking the guest cancelled after the host's screen loaded it", async () => {
    const { cancelSpots } = await import("@/lib/bookings/reserve");
    const [scan, cancel] = await Promise.all([
      checkInGuest({ hostId: "host", eventId, ticket: { bookingId }, now }),
      cancelSpots(db, { eventId, userId: "guest", now }),
    ]);
    // Whichever lands first wins; never both.
    expect(scan.ok && cancel.ok).toBe(false);
    const [row] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
    expect(row.status === "cancelled" && row.checkedInAt !== null).toBe(false);
  });

  it("refuses non-hosts, forged codes, other events' tickets and unconfirmed bookings", async () => {
    expect(await checkInGuest({ hostId: "guest", eventId, ticket: { bookingId }, now })).toEqual({ ok: false, reason: "not-host" });
    expect(await checkInGuest({ hostId: "host", eventId, ticket: { code: "T1.nope" }, now })).toEqual({ ok: false, reason: "bad-code" });
    expect(await checkInGuest({ hostId: "host", eventId: otherEventId, ticket: { code: ticketCode(bookingId) }, now })).toEqual({
      ok: false,
      reason: "other-event",
    });
    expect(await checkInGuest({ hostId: "host", eventId, ticket: { bookingId: pendingId }, now })).toEqual({ ok: false, reason: "not-confirmed" });
  });
});

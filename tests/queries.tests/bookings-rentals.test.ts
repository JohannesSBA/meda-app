// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addHandBooking, cancelHandBooking } from "@/lib/bookings/by-hand";
import type { RentalInput } from "@/lib/bookings/rental-form";
import { bookRental, cancelRental, changeRental, findRental } from "@/lib/bookings/rentals";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationContacts, organizationMembers, organizations, organizationSpaces, spaceClosures } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { cancelHostedEvent } from "@/lib/events/manage";
import { getPartnerHostCard } from "@/lib/hosts/card-queries";
import { dayStart } from "@/lib/organizations/calendar";
import { parseEventsFilter } from "@/lib/organizations/event-filter";
import { findNextUp, listCalendarDays, listDayEvents, listFilterChoices, listWorkspaceBookings, listWorkspaceEvents } from "@/lib/organizations/workspace-queries";
import { markPaidDirectly } from "@/lib/payments/direct";

/** A whole pitch booked by one guest (MED-61). */

vi.mock("server-only", () => ({}));

let db: Database;
let close: () => Promise<void>;
const NOW = new Date("2026-12-22T12:00:00Z");
const PLACE = { area: "Bole", latitude: 8.99, longitude: 38.78 };
const kebede = { name: "Kebede", phone: "+251911000101", email: null, notes: null };
let organizationId = "";
let near = "";
let far = "";
let rental: RentalInput;

const book = (changes: Partial<RentalInput> = {}, extra: object = {}) => bookRental(db, { actorId: "staff", rental: { ...rental, ...changes }, contact: kebede, payment: null, now: NOW, locale: "en", ...extra });
async function booked(...request: Parameters<typeof book>): Promise<string> {
  const result = await book(...request);
  if (!result.ok) throw new Error(result.reason);
  return result.eventId;
}
const find = (eventId: string) => findRental(db, { organizationId, eventId });

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "owner", "staff", "other");
});
beforeEach(async () => {
  await db.delete(directPayments);
  await db.delete(events);
  await db.delete(organizations);
  const deal = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
  const [bole, other] = await db.insert(organizations).values([{ ...deal, ...PLACE, name: "Bole pitch" }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId, role: "owner" },
    { userId: "staff", organizationId, role: "manager" },
    { userId: "other", organizationId: other.id, role: "owner" },
  ]);
  const rows = await db.insert(organizationSpaces).values([{ organizationId, name: "Near" }, { organizationId, name: "Far" }]).returning({ id: organizationSpaces.id });
  [near, far] = rows.map(({ id }) => id);
  rental = { spaceId: near, startsAt: new Date("2026-12-24T15:00:00Z"), durationMinutes: 60, priceSantim: 150_000 };
});
afterAll(() => close());

describe("booking a pitch", () => {
  it("makes the booking, the guest and the deposit in one go", async () => {
    const eventId = await booked({}, { payment: { method: "cash", amountSantim: 50_000 } });
    expect(await find(eventId)).toMatchObject({ startsAt: rental.startsAt, priceSantim: 150_000, cancelledAt: null, space: { name: "Near" }, guest: { name: "Kebede", phone: kebede.phone }, paid: [{ amountSantim: 50_000, method: "cash" }] });
    const [event] = await db.select().from(events);
    expect(event).toMatchObject({ ...PLACE, venue: "Bole pitch", organizerId: "owner", organizationId, visibility: "private", payment: "direct", capacity: 1, isRental: true });
  });

  it("can be free, and knows a guest by their number", async () => {
    await booked({ priceSantim: 0 });
    await booked({ spaceId: far }, { contact: { ...kebede, name: "Kebede W." } });
    expect(await db.select({ name: organizationContacts.name }).from(organizationContacts)).toEqual([{ name: "Kebede" }]);
  });

  it("refuses a pitch that is taken or closed, and keeps nothing of the try", async () => {
    await booked();
    expect(await book({ startsAt: new Date("2026-12-24T15:30:00Z") }, { contact: { ...kebede, phone: "+251911000109" } })).toEqual({ ok: false, reason: "space-taken", message: expect.stringMatching(/^Near .*Pitch booking/) });
    await db.insert(spaceClosures).values({ spaceId: far, reason: "New turf", startsAt: new Date("2026-12-24T05:00:00Z"), endsAt: new Date("2026-12-24T20:00:00Z") });
    expect(await book({ spaceId: far })).toMatchObject({ reason: "space-taken", message: expect.stringContaining("New turf") });
    expect(await db.$count(events)).toBe(1);
    expect(await db.$count(organizationContacts)).toBe(1);
    expect(await book({ startsAt: new Date("2026-12-24T16:00:00Z") })).toMatchObject({ ok: true });
  });

  it("is only for a running partner that has said where it is", async () => {
    expect(await book({}, { actorId: "stranger" })).toEqual({ ok: false, reason: "not-partner" });
    // Another partner's pitch.
    expect(await book({}, { actorId: "other" })).toEqual({ ok: false, reason: "no-place" });
    await db.update(organizations).set(PLACE);
    expect(await book({}, { actorId: "other" })).toMatchObject({ reason: "space-taken" });
    await db.update(organizations).set({ pausedAt: NOW });
    expect(await book()).toEqual({ ok: false, reason: "paused" });
    await db.update(organizations).set({ pausedAt: null });
    await db.delete(organizationMembers).where(eq(organizationMembers.userId, "owner"));
    expect(await book()).toEqual({ ok: false, reason: "no-owner" });
  });
});

describe("changing a pitch booking", () => {
  const change = (eventId: string, changes: Partial<RentalInput>, actorId = "staff") => changeRental(db, { eventId, actorId, rental: { ...rental, ...changes }, now: NOW, locale: "en" });

  it("moves it to another pitch and time, unless something is there", async () => {
    const eventId = await booked();
    await booked({ spaceId: far });
    expect(await change(eventId, { spaceId: far })).toMatchObject({ reason: "space-taken" });
    // It is never in its own way.
    expect(await change(eventId, { durationMinutes: 120 })).toEqual({ ok: true });
    expect(await change(eventId, { spaceId: far, startsAt: new Date("2026-12-24T16:00:00Z"), priceSantim: 0 })).toEqual({ ok: true });
    expect(await find(eventId)).toMatchObject({ space: { name: "Far" }, priceSantim: 0, durationMinutes: 60 });
  });

  it("keeps the price at what was paid or more, also on a retired pitch", async () => {
    const eventId = await booked({}, { payment: { method: "cash", amountSantim: 50_000 } });
    expect(await change(eventId, { priceSantim: 40_000 })).toEqual({ ok: false, reason: "below-paid", paidSantim: 50_000 });
    await db.update(organizationSpaces).set({ retiredAt: NOW }).where(eq(organizationSpaces.id, near));
    expect(await change(eventId, { priceSantim: 50_000 })).toEqual({ ok: true });
    expect(await change(eventId, { durationMinutes: 90 })).toMatchObject({ reason: "space-taken" });
  });

  it("frees the pitch when cancelled, and keeps the payment on record", async () => {
    const eventId = await booked({}, { payment: { method: "cash", amountSantim: 50_000 } });
    expect(await cancelRental(db, { eventId, actorId: "other", now: NOW })).toEqual({ ok: false, reason: "not-yours" });
    expect(await cancelRental(db, { eventId, actorId: "staff", now: NOW })).toEqual({ ok: true });
    expect(await find(eventId)).toMatchObject({ cancelledAt: NOW, paid: [{ amountSantim: 50_000 }] });
    expect((await db.select().from(bookings))[0]).toMatchObject({ status: "cancelled", cancelledAt: NOW });
    expect(await cancelRental(db, { eventId, actorId: "staff", now: NOW })).toEqual({ ok: false, reason: "cancelled" });
    expect(await change(eventId, {})).toEqual({ ok: false, reason: "cancelled" });
    expect(await book()).toMatchObject({ ok: true });
  });

  it("is paid like any booking, but never handled like an event", async () => {
    const eventId = await booked();
    const bookingId = (await find(eventId))?.bookingId ?? "";
    const request = { eventId, actorId: "staff", now: NOW };
    expect(await markPaidDirectly(db, { ...request, bookingId, payment: { method: "cash", amountSantim: 150_001 } })).toEqual({ ok: false, reason: "too-much" });
    expect(await markPaidDirectly(db, { ...request, bookingId, payment: { method: "cash", amountSantim: 150_000 } })).toEqual({ ok: true });
    expect(await addHandBooking(db, { ...request, contact: { ...kebede, phone: null }, spots: 1 })).toEqual({ ok: false, reason: "not-yours" });
    expect(await cancelHandBooking(db, { ...request, bookingId })).toEqual({ ok: false, reason: "not-yours" });
    expect(await cancelHostedEvent(db, { eventId, hostId: "staff", now: NOW })).toEqual({ ok: false, reason: "not-host" });
  });
});

describe("where a pitch booking shows", () => {
  it("is in the calendar and the bookings, not among the events", async () => {
    const eventId = await booked({}, { payment: { method: "cash", amountSantim: 50_000 } });
    const [from, to] = [dayStart("2026-12-24") as Date, dayStart("2026-12-25") as Date];
    const calendar = await listCalendarDays(db, { organizationId, spaceId: null, from, to, perDay: 3, now: NOW });
    expect(calendar.get("2026-12-24")?.events).toMatchObject([{ id: eventId, isRental: true, renterName: "Kebede", spaceName: "Near" }]);
    expect(await listDayEvents(db, { organizationId, spaceId: near, from, to, now: NOW })).toMatchObject([{ id: eventId, spaceId: near, collectedSantim: 50_000 }]);
    expect(await listDayEvents(db, { organizationId, spaceId: far, from, to, now: NOW })).toEqual([]);
    expect((await listWorkspaceBookings(db, { organizationId, view: "upcoming", page: 1, now: NOW })).items).toMatchObject([{ guestName: "Kebede", paid: false, event: { isRental: true, spaceName: "Near" } }]);
    expect((await listWorkspaceEvents(db, { organizationId, filter: parseEventsFilter({}), page: 1, now: NOW })).items).toEqual([]);
    expect((await listFilterChoices(db, organizationId)).kinds).toEqual([]);
    expect(await getPartnerHostCard(db, organizationId, new Date("2027-01-01T00:00:00Z"))).toMatchObject({ eventsHosted: 0 });
  });

  it("is what comes next until it's over, on its own pitch (MED-95)", async () => {
    const startsAt = new Date("2026-12-24T14:00:00Z");
    const eventId = await booked({ startsAt, durationMinutes: 60 });
    await booked({ startsAt: new Date("2026-12-25T14:00:00Z"), durationMinutes: 60 });
    const next = (minutesIn: number, spaceId: string | null = near) => findNextUp(db, { organizationId, spaceId, now: new Date(startsAt.getTime() + minutesIn * 60_000) });
    expect(await next(-30)).toMatchObject({ id: eventId, spaceId: near });
    expect(await next(59, null)).toMatchObject({ id: eventId });
    expect(await next(61)).toMatchObject({ startsAt: new Date("2026-12-25T14:00:00Z") });
    expect(await next(0, far)).toBeNull();
    await db.update(events).set({ cancelledAt: NOW }).where(eq(events.id, eventId));
    expect(await next(0)).toMatchObject({ startsAt: new Date("2026-12-25T14:00:00Z") });
  });

  it("is on both days when it runs past midnight", async () => {
    await booked({ startsAt: new Date("2026-12-24T20:00:00Z"), durationMinutes: 120 });
    for (const day of ["2026-12-24", "2026-12-25"]) {
      const from = dayStart(day) as Date;
      expect(await listDayEvents(db, { organizationId, spaceId: null, from, to: new Date(from.getTime() + 24 * 3_600_000), now: NOW })).toHaveLength(1);
    }
  });

  it("stays with its own partner", async () => {
    const eventId = await booked();
    const [other] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.name, "Other"));
    expect(await findRental(db, { organizationId: other.id, eventId })).toBeNull();
    expect(await find("nope")).toBeNull();
  });
});

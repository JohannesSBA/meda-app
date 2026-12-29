// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { deleteAccountData } from "@/lib/account/queries";
import { historyLine, wasText } from "@/lib/booking-history-copy";
import { addHandBooking, cancelHandBooking, changeHandBooking } from "@/lib/bookings/by-hand";
import { listBookingHistory } from "@/lib/bookings/history";
import { bookRental, cancelRental, changeRental } from "@/lib/bookings/rentals";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationMembers, organizations, organizationSpaces } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { undoPaidDirectly } from "@/lib/payments/direct";

vi.mock("server-only", () => ({}));

const NOW = new Date("2026-12-22T12:00:00Z");
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const contact = { name: "Kebede", phone: null, email: null, notes: null };
const rental = { startsAt: new Date("2026-12-24T15:00:00Z"), durationMinutes: 60, priceSantim: 150_000 };

let db: Database;
let close: () => Promise<void>;
let organizationId: string;
let near: string;
let far: string;

/** Each step as the screen says it, with what was there before. */
const steps = async (eventId: string, partnerId = organizationId) =>
  [...(await listBookingHistory(db, { organizationId: partnerId, eventId })).values()].flat().map((entry) => [historyLine(entry, "en"), "was" in entry && entry.was ? wasText(entry.was, "en").replaceAll(/\s/g, " ") : null]);

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
beforeEach(async () => {
  await db.delete(directPayments);
  await db.delete(events);
  await db.delete(organizations);
  await addPeople(db, "owner", "staff");
  const [partner] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 1, dealPeriod: "month", area: "Bole", latitude: 8.99, longitude: 38.78 }).returning({ id: organizations.id });
  organizationId = partner.id;
  await db.insert(organizationMembers).values([{ userId: "owner", organizationId, role: "owner" }, { userId: "staff", organizationId, role: "manager" }]);
  const spaces = await db.insert(organizationSpaces).values([{ organizationId, name: "Near" }, { organizationId, name: "Far" }]).returning({ id: organizationSpaces.id });
  [near, far] = spaces.map(({ id }) => id);
});
afterAll(() => close());

it("says who booked a pitch, took money, changed and cancelled it, in order", async () => {
  const booked = await bookRental(db, { actorId: "staff", rental: { ...rental, spaceId: near }, contact, payment: { method: "cash", amountSantim: 50_000 }, now: NOW, locale: "en" });
  if (!booked.ok) throw new Error(booked.reason);
  const { eventId } = booked;
  const change = (values: object, now: Date) => changeRental(db, { eventId, actorId: "owner", rental: { ...rental, spaceId: near, ...values }, now, locale: "en" });
  // Saved as it was: nothing to tell.
  expect(await change({}, later(5))).toEqual({ ok: true });
  expect(await change({ spaceId: far, priceSantim: 120_000 }, later(10))).toEqual({ ok: true });
  const [{ id: paymentId }] = await db.select({ id: directPayments.id }).from(directPayments);
  await undoPaidDirectly(db, { eventId, paymentId, actorId: "owner", now: later(20) });
  await cancelRental(db, { eventId, actorId: "staff", now: later(30) });

  const [{ by: owner }] = [...(await listBookingHistory(db, { organizationId, eventId })).values()].flat().filter((entry) => entry.action === "changed");
  const [{ by: staff }] = [...(await listBookingHistory(db, { organizationId, eventId })).values()].flat();
  expect(await steps(eventId)).toEqual([
    [`Booked by ${staff}`, null],
    [`500 ETB recorded as paid by ${staff}`, null],
    [`Changed by ${owner}`, "Near, 1,500 ETB"],
    [`Payment of 500 ETB undone by ${owner}`, null],
    [`Cancelled by ${staff}`, null],
  ]);
  // Another partner sees none of it.
  expect(await steps(eventId, near)).toEqual([]);

  await deleteAccountData(db, { userId: "staff", now: later(40) });
  expect((await steps(eventId))[0]).toEqual(["Booked by someone who deleted their account", null]);
});

it("keeps the history of a booking by hand on an event, through cancelling and booking again", async () => {
  const [{ id: eventId }] = await db
    .insert(events)
    .values({ title: "Friday 5-a-side", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: rental.startsAt, durationMinutes: 90, priceSantim: 0, capacity: 10, organizerId: "owner", organizationId, visibility: "link" })
    .returning({ id: events.id });
  const phoned = { ...contact, phone: "+251911000101" };
  await addHandBooking(db, { eventId, actorId: "staff", contact: phoned, spots: 2, now: NOW });
  const [{ id: bookingId }] = await db.select({ id: bookings.id }).from(bookings).where(eq(bookings.eventId, eventId));
  await changeHandBooking(db, { eventId, bookingId, actorId: "staff", spots: 3, now: later(1) });
  await cancelHandBooking(db, { eventId, bookingId, actorId: "staff", now: later(2) });
  await addHandBooking(db, { eventId, actorId: "staff", contact: phoned, spots: 1, now: later(3) });
  const entries = (await listBookingHistory(db, { organizationId, eventId })).get(bookingId) ?? [];
  expect(entries.map(({ action }) => action)).toEqual(["booked", "changed", "cancelled", "booked"]);
  expect((await steps(eventId))[1][1]).toBe("2 spots");
});

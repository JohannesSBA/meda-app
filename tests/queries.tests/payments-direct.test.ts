// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { deleteAccountData } from "@/lib/account/queries";
import { addHandBooking } from "@/lib/bookings/by-hand";
import { findBooking } from "@/lib/bookings/queries";
import { cancelSpots, reserveSpots } from "@/lib/bookings/reserve";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationMembers, organizations, payments, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { listAttendees } from "@/lib/events/manage";
import { countHold } from "@/tests/support/test-limits";
import { listWorkspaceBookings } from "@/lib/organizations/workspace-queries";
import { listPaymentsWithoutBooking, markPaidDirectly, undoPaidDirectly } from "@/lib/payments/direct";
import { parseDirectPayment } from "@/lib/payments/direct-rules";

const NOW = new Date("2026-12-22T12:00:00Z");
const AFTER = new Date("2026-12-26T12:00:00Z");
const game = {
  title: "Friday 5-a-side",
  kind: "5-a-side" as const,
  venue: "Bole pitch",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  startsAt: new Date("2026-12-25T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15_000,
  capacity: 10,
  payment: "direct" as const,
};

let db: Database;
let close: () => Promise<void>;
let organizationId: string;
let eventId: string;
let bookingId: string;

const addEvent = async (overrides: Partial<NewEventRow> = {}) =>
  (await db.insert(events).values({ ...game, organizerId: "owner", organizationId, visibility: "link", ...overrides }).returning({ id: events.id }))[0].id;
const mark = (overrides: Partial<Parameters<typeof markPaidDirectly>[1]> = {}) =>
  markPaidDirectly(db, { eventId, bookingId, actorId: "staff", payment: { method: "cash", amountSantim: 30_000 }, now: NOW, ...overrides });
const undo = (paymentId: string, actorId = "staff") => undoPaidDirectly(db, { eventId, paymentId, actorId, now: NOW });
const isPaid = async () => (await listWorkspaceBookings(db, { organizationId, view: "upcoming", page: 1, now: NOW })).items.map((row) => row.paid);
const standing = async () => (await listAttendees(db, eventId))[0].direct.at(0);

beforeAll(async () => {
  ({ db, close } = await createTestDb({ enableChapa: true, openPublicSide: true }));
});
beforeEach(async () => {
  await db.delete(directPayments);
  await db.delete(payments);
  await db.delete(events);
  await db.delete(organizations);
  // Again each time: one test deletes the guest's account.
  await addPeople(db, "owner", "staff", "other-owner", "guest");
  const deal = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
  const [bole, other] = await db.insert(organizations).values([{ ...deal, name: "Bole pitch" }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId, role: "owner" },
    { userId: "staff", organizationId, role: "manager" },
    { userId: "other-owner", organizationId: other.id, role: "owner" },
  ]);
  eventId = await addEvent();
  const booked = await reserveSpots(db, { countHold, eventId, user: { id: "guest" }, spots: 2, now: NOW });
  if (!booked.ok) throw new Error(booked.reason);
  bookingId = booked.bookingId;
});
afterAll(() => close());

it("lists and takes payment for a hand booking worth more than 2^31 santim", async () => {
  await db.update(events).set({ priceSantim: 10_000_000, capacity: 300 }).where(eq(events.id, eventId));
  const added = await addHandBooking(db, { eventId, actorId: "staff", contact: { name: "Big company", phone: null, email: null, notes: null }, spots: 215, now: NOW });
  if (!added.ok) throw new Error(added.reason);
  expect(await isPaid()).toEqual([false, false]);
  const formData = new FormData();
  formData.set("method", "bank_transfer");
  formData.set("amountEtb", "21500000");
  const payment = parseDirectPayment(formData);
  if (!payment) throw new Error("not read");
  const [{ id }] = await db.select({ id: bookings.id }).from(bookings).where(eq(bookings.spots, 215));
  expect(await mark({ bookingId: id, payment })).toEqual({ ok: true });
  expect((await isPaid()).sort()).toEqual([false, true]);
});

it("records what a guest paid, once, and takes it back without losing the record", async () => {
  expect(await isPaid()).toEqual([false]);
  expect(await mark()).toEqual({ ok: true });
  expect(await isPaid()).toEqual([true]);
  expect(await findBooking(db, { eventId, userId: "guest" })).toMatchObject({ paidToPartnerSantim: 30_000 });
  expect(await mark()).toEqual({ ok: false, reason: "already-paid" });
  const first = await standing();
  expect(first).toMatchObject({ amountSantim: 30_000, method: "cash" });
  expect(await undo(first!.id, "owner")).toEqual({ ok: true });
  expect(await undo(first!.id)).toEqual({ ok: false, reason: "already-undone" });
  expect(await standing()).toBeUndefined();
  expect(await isPaid()).toEqual([false]);
  expect(await mark({ payment: { method: "bank_transfer", amountSantim: 10_000 }, now: AFTER })).toEqual({ ok: true });
  // Part of the price isn't paid, and an undone row never counts.
  expect(await isPaid()).toEqual([false]);
  expect(await db.select().from(directPayments).orderBy(directPayments.createdAt)).toEqual([
    expect.objectContaining({ recordedBy: "staff", undoneBy: "owner", undoneAt: NOW }),
    expect.objectContaining({ method: "bank_transfer", undoneAt: null }),
  ]);
  expect(await listAttendees(db, eventId)).toHaveLength(1);
});

it("takes a deposit and then the rest, never more than the price in all (MED-62)", async () => {
  const pay = (amountSantim: number, method: "cash" | "other" = "cash", now = NOW) => mark({ payment: { method, amountSantim }, now });
  expect(await pay(10_000)).toEqual({ ok: true });
  expect(await pay(20_001)).toEqual({ ok: false, reason: "too-much" });
  expect(await pay(20_000, "other", AFTER)).toEqual({ ok: true });
  expect(await pay(1)).toEqual({ ok: false, reason: "already-paid" });
  // Two payments are still one booking, paid once.
  expect(await isPaid()).toEqual([true]);
  const [attendee, ...others] = await listAttendees(db, eventId);
  expect(others).toEqual([]);
  expect(attendee.direct.map(({ amountSantim, method, paidAt }) => [amountSantim, method, new Date(paidAt)])).toEqual([[10_000, "cash", NOW], [20_000, "other", AFTER]]);
  expect(await findBooking(db, { eventId, userId: "guest" })).toMatchObject({ paidToPartnerSantim: 30_000 });
  expect(await undo(attendee.direct[0].id)).toEqual({ ok: true });
  expect(await isPaid()).toEqual([false]);
  expect((await standing())?.amountSantim).toBe(20_000);
});

it("refuses anyone who doesn't run the event, too much money, and other events' bookings", async () => {
  for (const actorId of ["other-owner", "guest"]) expect(await mark({ actorId })).toEqual({ ok: false, reason: "not-yours" });
  expect(await mark({ payment: { method: "cash", amountSantim: 30_001 } })).toEqual({ ok: false, reason: "too-much" });
  expect(await mark({ eventId: await addEvent() })).toEqual({ ok: false, reason: "no-booking" });
  expect(await mark({ bookingId: "nope" })).toEqual({ ok: false, reason: "no-booking" });
  expect(await db.select().from(directPayments)).toEqual([]);
  await mark();
  const { id } = (await standing())!;
  expect(await undo(id, "other-owner")).toEqual({ ok: false, reason: "not-yours" });
  expect(await undoPaidDirectly(db, { eventId: await addEvent(), paymentId: id, actorId: "staff", now: NOW })).toEqual({ ok: false, reason: "already-undone" });
  expect(await standing()).toBeDefined();
});

it("keeps the money on a cancelled booking, for the partner to give back, and on it if they book again", async () => {
  await mark();
  expect(await cancelSpots(db, { eventId, userId: "guest", now: NOW })).toEqual({ ok: true, refundDue: [] });
  expect(await mark()).toEqual({ ok: false, reason: "no-booking" });
  const paid = (await standing())!;
  expect(paid.amountSantim).toBe(30_000);
  await reserveSpots(db, { countHold, eventId, user: { id: "guest" }, spots: 3, now: NOW });
  expect(await findBooking(db, { eventId, userId: "guest" })).toMatchObject({ status: "confirmed", spots: 3, paidToPartnerSantim: 30_000 });
  expect(await isPaid()).toEqual([false]);
  expect(await undo(paid.id)).toEqual({ ok: true });
});

it("takes money directly on an online event only from guests added by hand", async () => {
  eventId = await addEvent({ payment: "online" });
  const online = await reserveSpots(db, { countHold, eventId, user: { id: "guest" }, spots: 2, now: NOW });
  if (!online.ok) throw new Error(online.reason);
  expect(await mark({ bookingId: online.bookingId })).toEqual({ ok: false, reason: "nothing-due" });
  await db.insert(payments).values({ txRef: "meda-1", bookingId: online.bookingId, eventId, userId: "guest", amountSantim: 30_000, spots: 2, status: "paid" });
  expect(await mark({ bookingId: online.bookingId })).toEqual({ ok: false, reason: "already-paid" });
  await addHandBooking(db, { eventId, actorId: "staff", contact: { name: "Kebede", phone: null, email: null, notes: null }, spots: 2, now: NOW });
  const [{ id }] = await db.select({ id: bookings.id }).from(bookings).where(eq(bookings.eventId, eventId)).orderBy(bookings.userId).limit(1).offset(1);
  expect(await mark({ bookingId: id })).toEqual({ ok: true });
});

it("keeps what a guest paid after they delete their account, and lets the partner take it back", async () => {
  await mark();
  await deleteAccountData(db, { userId: "guest", now: NOW });
  expect(await listAttendees(db, eventId)).toEqual([]);
  const [kept, ...others] = await listPaymentsWithoutBooking(db, eventId);
  expect(kept).toMatchObject({ amountSantim: 30_000, method: "cash" });
  expect(others).toEqual([]);
  expect(await undo(kept.id)).toEqual({ ok: true });
  expect(await listPaymentsWithoutBooking(db, eventId)).toEqual([]);
});

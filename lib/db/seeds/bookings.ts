import { inArray, or } from "drizzle-orm";
import type { BookingChange, BookingWas } from "@/lib/bookings/history-rules";
import { bookingChanges, bookings as bookingsTable, checkInProblems, directPayments, events as eventsTable, payments, type NewBookingRow } from "@/lib/db/schema";
import { EVENTS, eventId, startOf, type EventKey } from "@/lib/db/seeds/events";
import { emailOf, PEOPLE, type PersonKey } from "@/lib/db/seeds/people";
import { contactId, type ContactKey } from "@/lib/db/seeds/partners";
import { daysFrom, isSeeded, minutesFrom, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import type { DirectPaymentMethod } from "@/lib/payments/direct-rules";
import { TX_REF_PREFIX, type PaymentStatus, type RefundMethod } from "@/lib/payments/rules";
import { feeSantim } from "@/lib/payouts/rules";
import type { CheckInProblem } from "@/lib/tickets/rules";

const FEE_BASIS_POINTS = 500;
const HOLD_MINUTES = 15;

type BookingStateName = "confirmed" | "checked-in" | "holding" | "lapsed" | "cancelled";

type SeedBooking = {
  event: EventKey;
  guest: PersonKey;
  spots: number;
  /** `lapsed`: the guest never paid, so the hold ended. */
  state: BookingStateName;
  payment?: PaymentStatus;
  refundMethod?: RefundMethod;
};

/** The guests of a finished paid event, all paid; the first `arrived` of them were checked in. */
function pastGuests(event: EventKey, arrived: number, payment: PaymentStatus = "paid"): SeedBooking[] {
  const guests: PersonKey[] = ["yonas", "liya", "abel", "marta"];
  return guests.map((guest, index) => ({ event, guest, spots: 1 + (index % 2), state: index < arrived ? "checked-in" : "confirmed", payment }));
}

export const BOOKINGS: readonly SeedBooking[] = [
  { event: "sunriseRun", guest: "yonas", spots: 1, state: "confirmed" },
  { event: "sunriseRun", guest: "liya", spots: 2, state: "confirmed" },
  { event: "sunriseRun", guest: "abel", spots: 1, state: "cancelled" },
  { event: "parkYoga", guest: "yonas", spots: 2, state: "confirmed", payment: "paid" },
  { event: "parkYoga", guest: "liya", spots: 1, state: "holding", payment: "initialized" },
  { event: "parkYoga", guest: "abel", spots: 1, state: "lapsed", payment: "failed" },
  // Full
  { event: "openMic", guest: "yonas", spots: 2, state: "confirmed" },
  { event: "openMic", guest: "liya", spots: 2, state: "confirmed" },
  { event: "openMic", guest: "marta", spots: 2, state: "confirmed" },
  { event: "membersGame", guest: "yonas", spots: 1, state: "confirmed", payment: "paid" },
  { event: "danceWorkshop", guest: "marta", spots: 2, state: "confirmed", payment: "paid" },
  { event: "cancelledConcert", guest: "yonas", spots: 2, state: "cancelled", payment: "refund_due" },
  { event: "cancelledConcert", guest: "liya", spots: 1, state: "cancelled", payment: "refund_pending", refundMethod: "chapa" },
  { event: "cancelledConcert", guest: "abel", spots: 1, state: "cancelled", payment: "refunded", refundMethod: "chapa" },
  { event: "cancelledConcert", guest: "marta", spots: 3, state: "cancelled", payment: "refunded", refundMethod: "manual" },
  { event: "reportedHike", guest: "yonas", spots: 1, state: "confirmed", payment: "paid" },
  { event: "reportedHike", guest: "liya", spots: 1, state: "confirmed", payment: "paid" },
  { event: "reportedHike", guest: "abel", spots: 2, state: "confirmed", payment: "paid" },
  { event: "liveTournament", guest: "yonas", spots: 5, state: "checked-in", payment: "paid" },
  { event: "liveTournament", guest: "abel", spots: 5, state: "confirmed", payment: "paid" },
  { event: "arenaLeague", guest: "yonas", spots: 5, state: "confirmed" },
  { event: "arenaLeague", guest: "liya", spots: 2, state: "confirmed" },
  { event: "arenaTraining", guest: "marta", spots: 1, state: "confirmed" },
  { event: "arenaPickup", guest: "yonas", spots: 2, state: "confirmed" },
  { event: "arenaPickup", guest: "liya", spots: 1, state: "confirmed" },
  { event: "arenaPickup", guest: "abel", spots: 1, state: "cancelled" },
  { event: "arenaPast", guest: "yonas", spots: 5, state: "checked-in" },
  { event: "arenaPast", guest: "abel", spots: 3, state: "confirmed" },
  { event: "arenaPast", guest: "liya", spots: 1, state: "cancelled" },
  { event: "pausedFutsal", guest: "liya", spots: 2, state: "confirmed" },
  ...pastGuests("payoutDue", 4),
  ...pastGuests("payoutSending", 3),
  ...pastGuests("payoutPaid", 4),
  ...pastGuests("payoutFailed", 4),
  ...pastGuests("payoutCancelled", 0, "refund_due").map((booking) => ({ ...booking, state: "cancelled" as const })),
  ...pastGuests("payoutFewCheckIns", 0),
  ...pastGuests("payoutReported", 3),
  ...pastGuests("payoutInReview", 3),
  ...pastGuests("payoutHostBanned", 4),
];

/** Bookings Bole Sports Arena made by hand, for guests without a Meda account. */
export const HAND_BOOKINGS: readonly { event: EventKey; contact: ContactKey; spots: number; state: Extract<BookingStateName, "confirmed" | "checked-in" | "cancelled"> }[] = [
  { event: "arenaLeague", contact: "kebede", spots: 5, state: "confirmed" },
  { event: "arenaLeague", contact: "almaz", spots: 1, state: "cancelled" },
  { event: "arenaTraining", contact: "almaz", spots: 2, state: "confirmed" },
  { event: "arenaPickup", contact: "kebede", spots: 5, state: "confirmed" },
  { event: "arenaPickup", contact: "almaz", spots: 1, state: "confirmed" },
  { event: "arenaPast", contact: "kebede", spots: 4, state: "checked-in" },
  { event: "arenaPast", contact: "walkIn", spots: 1, state: "checked-in" },
  { event: "arenaPast", contact: "erased", spots: 2, state: "confirmed" },
  { event: "rentalDue", contact: "kebede", spots: 1, state: "confirmed" },
  { event: "rentalPaid", contact: "almaz", spots: 1, state: "confirmed" },
  { event: "rentalFree", contact: "walkIn", spots: 1, state: "confirmed" },
  { event: "rentalPast", contact: "kebede", spots: 1, state: "confirmed" },
  { event: "rentalCancelled", contact: "almaz", spots: 1, state: "cancelled" },
];

/** What guests paid the arena directly, for its pickup night unless `event` says otherwise, as its team recorded it. */
const DIRECT_PAYMENTS: readonly { event?: EventKey; booking: string; amountSantim: number; method: DirectPaymentMethod; part?: 1 | 2; undone?: true }[] = [
  { booking: "yonas", amountSantim: 30_000, method: "cash" },
  // Cancelled after paying: the arena still has the money.
  { booking: "abel", amountSantim: 15_000, method: "mobile_money" },
  // Part of what five spots cost
  { booking: "contact:kebede", amountSantim: 50_000, method: "bank_transfer" },
  { booking: "contact:almaz", amountSantim: 15_000, method: "cash", undone: true },
  // A deposit, then two whole pitches
  { event: "rentalDue", booking: "contact:kebede", amountSantim: 100_000, method: "mobile_money" },
  { event: "rentalPaid", booking: "contact:almaz", amountSantim: 120_000, method: "cash" },
  { event: "rentalPast", booking: "contact:kebede", amountSantim: 80_000, method: "bank_transfer" },
  { event: "rentalPast", booking: "contact:kebede", amountSantim: 100_000, method: "other", part: 2 },
];

/** What the arena's team changed on a booking after making it, and what it was before (MED-62). */
const CHANGES: readonly { event: EventKey; contact: ContactKey; was: BookingWas }[] = [
  { event: "rentalDue", contact: "kebede", was: { spaceName: "Far pitch", priceSantim: 240_000 } },
  { event: "arenaLeague", contact: "kebede", was: { spots: 3 } },
];

function bookingId({ event, guest }: SeedBooking): string {
  return seedId(`booking:${event}:${guest}`);
}

function amountOf({ event, spots }: SeedBooking): number {
  return EVENTS[event].priceSantim * spots;
}

/** What guests paid for an event, and Meda's fee on it: what a payout is made of. */
export function takings(event: EventKey): { totalSantim: number; feeSantim: number } {
  const paid = BOOKINGS.filter((booking) => booking.event === event && booking.payment);
  return {
    totalSantim: paid.reduce((sum, booking) => sum + amountOf(booking), 0),
    feeSantim: paid.reduce((sum, booking) => sum + feeSantim(amountOf(booking), FEE_BASIS_POINTS), 0),
  };
}

/** Booked two weeks before the start, or yesterday when that is sooner: always before now and the start. */
function bookedAt(booking: Pick<SeedBooking, "event" | "state">, now: Date): Date {
  if (booking.state === "holding") return now;
  return new Date(Math.min(daysFrom(startOf(booking.event, now), -9).getTime(), daysFrom(now, -1).getTime()));
}

function bookingRow(booking: Pick<SeedBooking, "event" | "spots" | "state">, whose: Pick<NewBookingRow, "id" | "userId" | "contactId">, now: Date): NewBookingRow {
  const createdAt = bookedAt(booking, now);
  const base = { ...whose, eventId: eventId(booking.event), spots: booking.spots, createdAt, updatedAt: createdAt };
  switch (booking.state) {
    case "confirmed":
      return { ...base, status: "confirmed" };
    case "checked-in":
      return { ...base, status: "confirmed", checkedInAt: minutesFrom(startOf(booking.event, now), 5), checkInId: seedId(`arrival:${whose.id}`) };
    case "holding":
      return { ...base, status: "pending", holdExpiresAt: minutesFrom(now, HOLD_MINUTES) };
    case "lapsed":
      return { ...base, status: "cancelled", holdExpiresAt: minutesFrom(createdAt, HOLD_MINUTES), cancelledAt: minutesFrom(createdAt, HOLD_MINUTES) };
    case "cancelled":
      return { ...base, status: "cancelled", cancelledAt: minutesFrom(createdAt, 60) };
  }
}

function paymentRow(booking: SeedBooking, status: PaymentStatus, now: Date): typeof payments.$inferInsert {
  const id = seedId(`payment:${booking.event}:${booking.guest}`);
  const createdAt = bookedAt(booking, now);
  const amountSantim = amountOf(booking);
  const settled = status !== "initialized" && status !== "failed";
  return {
    id,
    txRef: `${TX_REF_PREFIX}${id.replaceAll("-", "")}`,
    bookingId: bookingId(booking),
    eventId: eventId(booking.event),
    userId: PEOPLE[booking.guest].id,
    payerEmail: emailOf(booking.guest),
    amountSantim,
    spots: booking.spots,
    status,
    checkoutUrl: status === "initialized" ? "https://checkout.example.com/seed" : null,
    createdAt,
    updatedAt: createdAt,
    // Only an approved host's payments split at checkout.
    payoutSubaccountId: EVENTS[booking.event].host === "selam" ? "seed-subaccount-selam" : null,
    medaFeeSantim: feeSantim(amountSantim, FEE_BASIS_POINTS),
    ...(settled ? { chapaReference: `SEED-${id.slice(-8)}`, verifiedAt: minutesFrom(createdAt, 3) } : {}),
    ...(booking.refundMethod ? { refundMethod: booking.refundMethod, refundedBy: PEOPLE.admin.id, refundRequestedAt: minutesFrom(createdAt, 120) } : {}),
    ...(booking.refundMethod === "chapa" ? { refundReference: `SEED-REFUND-${id.slice(-8)}` } : {}),
    ...(status === "refunded" ? { refundedAt: minutesFrom(createdAt, 180) } : {}),
  };
}

function directPaymentRow({ event = "arenaPickup", booking, amountSantim, method, part = 1, undone }: (typeof DIRECT_PAYMENTS)[number], now: Date): typeof directPayments.$inferInsert {
  const createdAt = minutesFrom(now, part === 1 ? -90 : -20);
  return {
    id: seedId(`direct-payment:${event}:${booking}:${part}`),
    eventId: eventId(event),
    bookingId: seedId(`booking:${event}:${booking}`),
    amountSantim,
    method,
    recordedBy: PEOPLE.samuel.id,
    createdAt,
    ...(undone ? { undoneAt: minutesFrom(createdAt, 30), undoneBy: PEOPLE.tigist.id } : {}),
  };
}

/** Everything the arena's team did to its hand bookings: Samuel takes them, and the owner changes or cancels them. */
function changeRows(now: Date): (typeof bookingChanges.$inferInsert)[] {
  return HAND_BOOKINGS.flatMap((booking) => {
    const id = seedId(`booking:${booking.event}:contact:${booking.contact}`);
    const createdAt = bookedAt(booking, now);
    const change = CHANGES.find(({ event, contact }) => event === booking.event && contact === booking.contact);
    const step = (action: BookingChange, minutes: number, changedBy: string, was: BookingWas | null = null) => ({ id: seedId(`booking-change:${id}:${action}`), bookingId: id, action, was, changedBy, createdAt: minutesFrom(createdAt, minutes) });
    return [
      step("booked", 0, PEOPLE.samuel.id),
      ...(change ? [step("changed", 30, PEOPLE.tigist.id, change.was)] : []),
      ...(booking.state === "cancelled" ? [step("cancelled", 60, PEOPLE.tigist.id)] : []),
    ];
  });
}

/** People let in at the arena's past game while the phone had no internet, whose ticket turned out not to be good. */
function checkInProblemRows(now: Date): (typeof checkInProblems.$inferInsert)[] {
  const bookingOf = (key: string) => seedId(`booking:arenaPast:${key}`);
  const people: { reason: CheckInProblem; bookingId?: string }[] = [
    { reason: "already-in", bookingId: bookingOf("contact:kebede") },
    { reason: "not-confirmed", bookingId: bookingOf("liya") },
    { reason: "other-event" },
    { reason: "not-found" },
    { reason: "bad-code" },
  ];
  return people.map((row, index) => ({ ...row, id: seedId(`check-in-problem:${row.reason}`), eventId: eventId("arenaPast"), arrivedAt: minutesFrom(startOf("arenaPast", now), 10 + index), createdAt: minutesFrom(startOf("arenaPast", now), 40) }));
}

export const bookings: SeedArea = {
  name: "bookings",
  async clear(db) {
    // Payments outlive their event (the link is set to null), so ones made while testing a seeded event go here too.
    const seededEvents = db.select({ id: eventsTable.id }).from(eventsTable).where(isSeeded(eventsTable.id));
    await db.delete(payments).where(or(isSeeded(payments.id), inArray(payments.eventId, seededEvents)));
    // An event with money recorded on it can't be deleted, and partners.ts deletes every event of a seeded partner.
    const partnerEvents = db.select({ id: eventsTable.id }).from(eventsTable).where(isSeeded(eventsTable.organizationId));
    await db.delete(directPayments).where(inArray(directPayments.eventId, partnerEvents));
    await db.delete(bookingsTable).where(isSeeded(bookingsTable.id));
  },
  async fill(db, now) {
    await db.insert(bookingsTable).values([
      ...BOOKINGS.map((booking) => bookingRow(booking, { id: bookingId(booking), userId: PEOPLE[booking.guest].id }, now)),
      ...HAND_BOOKINGS.map((booking) => bookingRow(booking, { id: seedId(`booking:${booking.event}:contact:${booking.contact}`), contactId: contactId(booking.contact) }, now)),
    ]);
    await db.insert(payments).values(BOOKINGS.flatMap((booking) => (booking.payment ? [paymentRow(booking, booking.payment, now)] : [])));
    await db.insert(checkInProblems).values(checkInProblemRows(now));
    await db.insert(bookingChanges).values(changeRows(now));
    await db.insert(directPayments).values(DIRECT_PAYMENTS.map((payment) => directPaymentRow(payment, now)));
  },
};

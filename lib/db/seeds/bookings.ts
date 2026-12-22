import { inArray, or } from "drizzle-orm";
import { bookings as bookingsTable, events as eventsTable, payments, type NewBookingRow } from "@/lib/db/schema";
import { EVENTS, eventId, startOf, type EventKey } from "@/lib/db/seeds/events";
import { emailOf, PEOPLE, type PersonKey } from "@/lib/db/seeds/people";
import { contactId, type ContactKey } from "@/lib/db/seeds/partners";
import { daysFrom, isSeeded, minutesFrom, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import { TX_REF_PREFIX, type PaymentStatus, type RefundMethod } from "@/lib/payments/rules";
import { feeSantim } from "@/lib/payouts/rules";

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
  { event: "arenaPast", guest: "yonas", spots: 5, state: "checked-in" },
  { event: "arenaPast", guest: "abel", spots: 3, state: "confirmed" },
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
  { event: "arenaPast", contact: "kebede", spots: 4, state: "checked-in" },
  { event: "arenaPast", contact: "walkIn", spots: 1, state: "checked-in" },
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
      return { ...base, status: "confirmed", checkedInAt: minutesFrom(startOf(booking.event, now), 5) };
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

export const bookings: SeedArea = {
  name: "bookings",
  async clear(db) {
    // Payments outlive their event (the link is set to null), so ones made while testing a seeded event go here too.
    const seededEvents = db.select({ id: eventsTable.id }).from(eventsTable).where(isSeeded(eventsTable.id));
    await db.delete(payments).where(or(isSeeded(payments.id), inArray(payments.eventId, seededEvents)));
    await db.delete(bookingsTable).where(isSeeded(bookingsTable.id));
  },
  async fill(db, now) {
    await db.insert(bookingsTable).values([
      ...BOOKINGS.map((booking) => bookingRow(booking, { id: bookingId(booking), userId: PEOPLE[booking.guest].id }, now)),
      ...HAND_BOOKINGS.map((booking) => bookingRow(booking, { id: seedId(`booking:${booking.event}:contact:${booking.contact}`), contactId: contactId(booking.contact) }, now)),
    ]);
    await db.insert(payments).values(BOOKINGS.flatMap((booking) => (booking.payment ? [paymentRow(booking, booking.payment, now)] : [])));
  },
};

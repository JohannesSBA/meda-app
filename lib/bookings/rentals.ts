import { and, eq, isNull } from "drizzle-orm";
import { lockPartnerEvent, type PartnerEvent } from "@/lib/bookings/partner-event";
import type { BookingWas } from "@/lib/bookings/history-rules";
import type { RentalInput } from "@/lib/bookings/rental-form";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationContacts, organizations, organizationSpaces, type EventRow, type OrganizationContactRow } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/locales";
import { saveContact, type ContactInput } from "@/lib/organizations/contacts";
import { lockWorkspace } from "@/lib/organizations/queries";
import { may } from "@/lib/organizations/rules";
import { findVenuePlace } from "@/lib/organizations/space-setup";
import { checkSpaceFree } from "@/lib/organizations/spaces";
import { sumPayments, type DirectPaymentInput, type RecordedPayment } from "@/lib/payments/direct-rules";
import { recordedPaymentsSql } from "@/lib/payments/direct-sql";
import { recordBookingChange } from "@/lib/bookings/history";
import { isUuid } from "@/lib/uuid";

/**
 * A whole pitch booked for one guest (MED-61): a private event with one booking, made, changed and
 * cancelled together. Being an event is what keeps anything else off the pitch meanwhile, and lets
 * the calendar, the guest list and payments count it like the rest.
 */

/** What Meda calls one wherever its guest isn't named. Screens show it in the reader's language (`rentalTitle`). */
const RENTAL_TITLE = "Pitch booking";

/** `message` is the pitch's own answer, such as who has it then. */
type SpaceTaken = { ok: false; reason: "space-taken"; message: string };

/** A price of 0 has nothing to pay, which the database counts as paying online. */
const paymentFor = (priceSantim: number): EventRow["payment"] => (priceSantim > 0 ? "direct" : "online");

/** Holds the pitch until the transaction ends, or says why it can't be had. */
async function holdSpace(tx: Database, { organizationId, rental, exceptEventIds, locale }: { organizationId: string; rental: RentalInput; exceptEventIds?: string[]; locale: Locale }): Promise<SpaceTaken | null> {
  const slot = { title: RENTAL_TITLE, startsAt: rental.startsAt, durationMinutes: rental.durationMinutes };
  const taken = await checkSpaceFree(tx, { organizationId, spaceId: rental.spaceId, slots: [slot], exceptEventIds, locale });
  return taken && { ok: false, reason: "space-taken", message: taken.spaceId ?? "" };
}

export type BookRentalResult = { ok: true; eventId: string } | SpaceTaken | { ok: false; reason: "not-partner" | "not-allowed" | "paused" | "no-owner" | "no-place" };

/** Books the pitch for a guest, saving them as one of the partner's own, with what they paid already. */
export async function bookRental(
  db: Database,
  { actorId, rental, contact, payment, now, locale }: { actorId: string; rental: RentalInput; contact: ContactInput; payment: DirectPaymentInput | null; now: Date; locale: Locale },
): Promise<BookRentalResult> {
  return db.transaction(async (tx) => {
    const workspace = await lockWorkspace(tx, actorId);
    if (!workspace) return { ok: false, reason: "not-partner" };
    if (!may(workspace, "takeBookings")) return { ok: false, reason: "not-allowed" };
    if (workspace.pausedAt) return { ok: false, reason: "paused" };
    if (!workspace.ownerId) return { ok: false, reason: "no-owner" };
    const { organizationId } = workspace;
    const place = await findVenuePlace(tx, organizationId);
    if (!place) return { ok: false, reason: "no-place" };
    const taken = await holdSpace(tx, { organizationId, rental, locale });
    if (taken) return taken;

    const [partner] = await tx.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId));
    const [event] = await tx
      .insert(events)
      .values({
        ...rental,
        title: RENTAL_TITLE,
        kind: RENTAL_TITLE,
        venue: partner.name,
        area: place.area,
        latitude: place.latitude,
        longitude: place.longitude,
        capacity: 1,
        organizerId: workspace.ownerId,
        organizationId,
        visibility: "private",
        payment: paymentFor(rental.priceSantim),
        isRental: true,
        createdAt: now,
      })
      .returning({ id: events.id });
    const { id: contactId } = await saveContact(tx, { organizationId, contact, now });
    const [booking] = await tx.insert(bookings).values({ eventId: event.id, contactId, spots: 1, status: "confirmed", createdAt: now, updatedAt: now }).returning({ id: bookings.id });
    await recordBookingChange(tx, { bookingId: booking.id, action: "booked", actorId, now });
    if (payment) await tx.insert(directPayments).values({ eventId: event.id, bookingId: booking.id, ...payment, recordedBy: actorId, createdAt: now });
    return { ok: true, eventId: event.id };
  });
}

/** What the booking was before, for its history: only what the change replaced, or null when it's all the same. */
function whatChanged(before: PartnerEvent & { spaceName: string }, after: RentalInput): BookingWas | null {
  const isMoved = before.startsAt.getTime() !== after.startsAt.getTime() || before.durationMinutes !== after.durationMinutes;
  const was: BookingWas = {
    ...(isMoved ? { startsAt: before.startsAt.toISOString(), durationMinutes: before.durationMinutes } : {}),
    ...(before.spaceId !== after.spaceId ? { spaceName: before.spaceName } : {}),
    ...(before.priceSantim !== after.priceSantim ? { priceSantim: before.priceSantim } : {}),
  };
  return Object.keys(was).length > 0 ? was : null;
}

type RentalRequest = { eventId: string; actorId: string; now: Date };

/** The rented pitch, locked, unless it was cancelled or isn't the actor's partner's. */
async function lockRental(tx: Database, request: Pick<RentalRequest, "eventId" | "actorId">): Promise<PartnerEvent | { ok: false; reason: "not-yours" | "cancelled" }> {
  const event = await lockPartnerEvent(tx, request);
  if (!event?.isRental) return { ok: false, reason: "not-yours" };
  return event.cancelledAt ? { ok: false, reason: "cancelled" } : event;
}

export type ChangeRentalResult = { ok: true } | SpaceTaken | { ok: false; reason: "not-yours" | "cancelled" } | { ok: false; reason: "below-paid"; paidSantim: number };

/** Moves the booking to another time or pitch, or changes its price. Works afterwards too, to put the records right, and while the partner is paused. */
export async function changeRental(db: Database, { eventId, actorId, rental, locale, now }: RentalRequest & { rental: RentalInput; locale: Locale }): Promise<ChangeRentalResult> {
  return db.transaction(async (tx) => {
    const current = await lockRental(tx, { eventId, actorId });
    if ("ok" in current) return current;
    const paid = await tx.select({ amountSantim: directPayments.amountSantim }).from(directPayments).where(and(eq(directPayments.eventId, eventId), isNull(directPayments.undoneAt)));
    const paidSantim = sumPayments(paid);
    if (paidSantim > rental.priceSantim) return { ok: false, reason: "below-paid", paidSantim };
    const isMoved = rental.spaceId !== current.spaceId || rental.startsAt.getTime() !== current.startsAt.getTime() || rental.durationMinutes !== current.durationMinutes;
    // A new price alone goes through even when the pitch has since been retired.
    const taken = isMoved ? await holdSpace(tx, { organizationId: current.organizationId, rental, exceptEventIds: [eventId], locale }) : null;
    if (taken) return taken;
    await tx.update(events).set({ ...rental, payment: paymentFor(rental.priceSantim) }).where(eq(events.id, eventId));
    const [{ bookingId }] = await tx.update(bookings).set({ updatedAt: now }).where(eq(bookings.eventId, eventId)).returning({ bookingId: bookings.id });
    const [space] = await tx.select({ name: organizationSpaces.name }).from(organizationSpaces).where(eq(organizationSpaces.id, current.spaceId as string));
    const was = whatChanged({ ...current, spaceName: space.name }, rental);
    if (was) await recordBookingChange(tx, { bookingId, action: "changed", actorId, was, now });
    return { ok: true };
  });
}

export type CancelRentalResult = { ok: true } | { ok: false; reason: "not-yours" | "cancelled" };

/** Cancels the booking and frees the pitch. What the guest paid stays on record until the team undoes it. */
export async function cancelRental(db: Database, { eventId, actorId, now }: RentalRequest): Promise<CancelRentalResult> {
  return db.transaction(async (tx) => {
    const current = await lockRental(tx, { eventId, actorId });
    if ("ok" in current) return current;
    await tx.update(events).set({ cancelledAt: now }).where(eq(events.id, eventId));
    const [{ bookingId }] = await tx.update(bookings).set({ status: "cancelled", cancelledAt: now, updatedAt: now }).where(eq(bookings.eventId, eventId)).returning({ bookingId: bookings.id });
    await recordBookingChange(tx, { bookingId, action: "cancelled", actorId, now });
    return { ok: true };
  });
}

export type Rental = Pick<EventRow, "id" | "startsAt" | "durationMinutes" | "priceSantim" | "cancelledAt"> & {
  bookingId: string;
  space: { id: string; name: string };
  /** `name` is null once the partner erased who they were. */
  guest: Pick<OrganizationContactRow, "id" | "name" | "phone">;
  paid: RecordedPayment[];
};

/** One of the partner's pitch bookings, or null when it isn't one or isn't theirs. */
export async function findRental(db: Database, { organizationId, eventId }: { organizationId: string; eventId: string }): Promise<Rental | null> {
  if (!isUuid(eventId)) return null;
  const [row] = await db
    .select({
      id: events.id,
      startsAt: events.startsAt,
      durationMinutes: events.durationMinutes,
      priceSantim: events.priceSantim,
      cancelledAt: events.cancelledAt,
      bookingId: bookings.id,
      space: { id: organizationSpaces.id, name: organizationSpaces.name },
      guest: { id: organizationContacts.id, name: organizationContacts.name, phone: organizationContacts.phone },
      paid: recordedPaymentsSql,
    })
    .from(events)
    .innerJoin(bookings, eq(bookings.eventId, events.id))
    .innerJoin(organizationSpaces, eq(organizationSpaces.id, events.spaceId))
    .innerJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId), eq(events.isRental, true)));
  return row ?? null;
}

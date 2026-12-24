import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { accountIds, liveBookingSql, liveSpotsTaken } from "@/lib/bookings/queries";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, hostMessages, organizationContacts, payments, users, type BookingStatus, type EventRow, type HostMessageRow, type OrganizationContactRow } from "@/lib/db/schema";
import { lockEventActor } from "@/lib/events/access";
import { onlinePriceSantim } from "@/lib/events/payment";
import { runsEvent } from "@/lib/events/rules";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { decideEventCancel, decideEventEdit, type EditDecision, type EditRefusal } from "@/lib/events/manage-rules";
import type { NewEventInput } from "@/lib/events/new-event";
import type { EventVisibility } from "@/lib/events/visibility";
import { notify } from "@/lib/notifications/queries";
import { guestNameSql } from "@/lib/people/queries";
import { standingPayment, type RecordedPayment } from "@/lib/payments/direct";
import { markRefundDue } from "@/lib/payments/queries";
import { isUuid } from "@/lib/uuid";
import { checkHostCanSell } from "@/lib/hosts/check";
import { reviewEventEdits } from "@/lib/review/check";
import type { ReviewFlag } from "@/lib/review/rules";
import { checkSpaceFree } from "@/lib/organizations/spaces";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

/**
 * A host's changes to their own event (issue #32), each in one transaction with the event row
 * locked, so bookings can't slip in between the check and the write.
 */

/** The event, locked, when `hostId` runs it: as its host, or as someone in the partner it belongs to. */
async function lockHostedEvent(tx: Database, { eventId, hostId }: { eventId: string; hostId: string }): Promise<EventRow | null> {
  if (!isUuid(eventId)) return null;
  const actor = await lockEventActor(tx, hostId);
  const [row] = await tx.select().from(events).where(eq(events.id, eventId)).for("update");
  return row && !row.isRental && runsEvent(row, actor) ? row : null;
}

/** People holding spots at the event at `now` whom Meda can reach: guests a partner added by hand are left out. */
async function liveGuestIds(tx: Database, { eventId, now }: { eventId: string; now: Date }): Promise<string[]> {
  const rows = await tx
    .select({ userId: bookings.userId })
    .from(bookings)
    .where(and(eq(bookings.eventId, eventId), liveBookingSql("bookings", now)));
  return accountIds(rows);
}

/** Whether anyone went to pay on Meda, or paid the partner directly and hasn't been given it back. Cancelled bookings count too. */
async function anyPayments(tx: Database, eventId: string): Promise<boolean> {
  const [online] = await tx.select({ id: payments.id }).from(payments).where(eq(payments.eventId, eventId)).limit(1);
  if (online) return true;
  const [direct] = await tx.select({ id: directPayments.id }).from(directPayments).where(and(eq(directPayments.eventId, eventId), isNull(directPayments.undoneAt))).limit(1);
  return Boolean(direct);
}

/** Whether the locked event can become `input`, and who to tell when it moves. Shared by editing one event and a series' later dates. */
export async function checkEdit(tx: Database, { current, input, now, locale }: { current: EventRow; input: NewEventInput; now: Date; locale?: Locale }): Promise<{ decision: EditDecision; guestIds: string[] }> {
  const heldSpots = await liveSpotsTaken(tx, { eventId: current.id, now });
  const decision = decideEventEdit({ current, input, heldSpots, hasBookings: heldSpots > 0, hasPayments: await anyPayments(tx, current.id), now, locale });
  return { decision, guestIds: decision.ok && decision.notifyGuests ? await liveGuestIds(tx, { eventId: current.id, now }) : [] };
}

export type EditResult = (EditDecision & { ok: false }) | { ok: false; reason: "not-host" } | { ok: true; notifiedGuestIds: string[]; inReview: ReviewFlag[] };

/** Saves the host's edit, and notifies everyone booked when the time or the place changed. */
export async function editHostedEvent(
  db: Database,
  { eventId, hostId, input, visibility, now, locale }: { eventId: string; hostId: string; input: NewEventInput; /** Who a partner shows it to (MED-19); left alone when missing. */ visibility?: EventVisibility; now: Date; locale?: Locale },
): Promise<EditResult> {
  if (!hostId) throw new Error("editHostedEvent needs the host's id");
  return db.transaction(async (tx) => {
    const current = await lockHostedEvent(tx, { eventId, hostId });
    if (!current) return { ok: false, reason: "not-host" };
    const { decision, guestIds } = await checkEdit(tx, { current, input, now, locale });
    if (!decision.ok) return decision;
    const payment = input.payment ?? current.payment;
    if (payment === "direct" && !current.organizationId) return { ok: false, errors: { payment: EVENT_FORM_COPY[locale ?? DEFAULT_LOCALE].errors.directPartnersOnly } };
    // More spots or a higher price puts more on sale: the host must be allowed to sell it (issue #83).
    // So does moving from paying the partner directly to paying on Meda.
    // For a partner's event that is its owner, whoever edits it: they are the one paid.
    const sellerId = current.organizerId ?? hostId;
    const priceSantim = onlinePriceSantim({ ...input, payment });
    if (input.capacity > current.capacity || priceSantim > onlinePriceSantim(current)) {
      const errors = await checkHostCanSell(tx, { hostId: sellerId, actorId: hostId, input: { capacity: input.capacity, priceSantim }, exceptEventIds: [eventId], now, locale });
      if (errors) return { ok: false, errors };
    }

    const spaceId = input.spaceId === undefined ? current.spaceId : input.spaceId;
    const taken = await checkSpaceFree(tx, { organizationId: current.organizationId, spaceId, slots: [input], exceptEventIds: [eventId], locale });
    if (taken) return { ok: false, errors: taken };

    // Only a partner can hide its events; everyone else's stay public.
    const change = { ...input, payment, spaceId, visibility: (current.organizationId && visibility) || current.visibility };
    // A date changed on its own keeps that when its series changes (MED-54); saving the same again isn't a change.
    const isChanged = (Object.keys(change) as (keyof typeof change)[]).some((key) => String(change[key]) !== String(current[key]));
    await tx.update(events).set({ ...change, seriesEditedAt: current.seriesId && isChanged ? now : current.seriesEditedAt }).where(eq(events.id, eventId));
    // A move after guests paid, or a price raised by a host Meda doesn't know yet, waits for an admin (issue #86).
    const inReview = await reviewEventEdits(tx, { edits: [{ current, input: { ...input, payment } }], hostId: sellerId, now });
    for (const userId of guestIds) await notify(tx, { userId, kind: "event_changed", eventId });
    return { ok: true, notifiedGuestIds: guestIds, inReview };
  });
}

export type CancelEventResult =
  | { ok: false; reason: EditRefusal | "not-host" }
  | { ok: true; cancelledGuestIds: string[]; /** Those of them owed a refund. */ paidGuestIds: string[]; refundDue: string[] };

/**
 * Cancels the event: every live booking is cancelled and its guest notified, and paid bookings
 * are flagged for a refund.
 */
export async function cancelHostedEvent(
  db: Database,
  { eventId, hostId, now }: { eventId: string; hostId: string; now: Date },
): Promise<CancelEventResult> {
  if (!hostId) throw new Error("cancelHostedEvent needs the host's id");
  return db.transaction(async (tx) => {
    const current = await lockHostedEvent(tx, { eventId, hostId });
    if (!current) return { ok: false, reason: "not-host" };
    return cancelLockedEvent(tx, current, now);
  });
}

/**
 * Cancels an event whose row the caller locked: bookings cancelled, guests notified, paid ones owed
 * a refund. Shared with an admin deleting an event (lib/admin/queries.ts) and with cancelling several dates
 * of a series, which passes the same `told` for each so nobody is notified twice.
 */
export async function cancelLockedEvent(tx: Database, current: EventRow, now: Date, told: Set<string> = new Set()): Promise<CancelEventResult> {
  const decision = decideEventCancel(current, now);
  if (!decision.ok) return decision;

  await tx.update(events).set({ cancelledAt: now }).where(eq(events.id, current.id));
  const cancelled = await tx
    .update(bookings)
    .set({ status: "cancelled", holdExpiresAt: null, cancelledAt: now, updatedAt: now })
    .where(and(eq(bookings.eventId, current.id), liveBookingSql("bookings", now)))
    .returning({ id: bookings.id, userId: bookings.userId });
  const refundDue: string[] = [];
  const paidGuestIds: string[] = [];
  for (const { id, userId } of cancelled) {
    const owed = await markRefundDue(tx, { bookingId: id, now });
    refundDue.push(...owed);
    if (!userId) continue;
    if (owed.length > 0) paidGuestIds.push(userId);
    if (!told.has(userId)) await notify(tx, { userId, kind: "event_cancelled", eventId: current.id });
    told.add(userId);
  }
  return { ok: true, cancelledGuestIds: accountIds(cancelled), paidGuestIds, refundDue };
}

export type Attendee = {
  bookingId: string;
  userId: string | null;
  name: string | null;
  /** The guest a partner added by hand, or null for someone who booked on Meda. */
  contact: Pick<OrganizationContactRow, "id" | "phone" | "email" | "notes"> | null;
  spots: number;
  status: BookingStatus;
  holdExpiresAt: Date | null;
  /** Paid through Chapa. */
  paid: boolean;
  /** What the partner recorded as paid to it directly (MED-35). */
  direct: RecordedPayment | null;
  checkedInAt: Date | null;
};

/** Everyone who booked, cancelled ones last, for the host's attendee list. */
export async function listAttendees(db: Database, eventId: string): Promise<Attendee[]> {
  return db
    .select({
      bookingId: bookings.id,
      userId: bookings.userId,
      name: guestNameSql,
      contact: { id: organizationContacts.id, phone: organizationContacts.phone, email: organizationContacts.email, notes: organizationContacts.notes },
      spots: bookings.spots,
      status: bookings.status,
      holdExpiresAt: bookings.holdExpiresAt,
      paid: sql<boolean>`exists (select 1 from ${payments} as p where p.booking_id = ${bookings}.id and p.status = 'paid')`,
      direct: { id: directPayments.id, amountSantim: directPayments.amountSantim, method: directPayments.method },
      checkedInAt: bookings.checkedInAt,
    })
    .from(bookings)
    .leftJoin(users, eq(users.id, bookings.userId))
    .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .leftJoin(directPayments, standingPayment)
    .where(eq(bookings.eventId, eventId))
    .orderBy(sql`${bookings.status} = 'cancelled'`, asc(guestNameSql), asc(bookings.createdAt));
}

/**
 * Saves a host's message to everyone holding spots and notifies each of them (issue #60), with
 * the event row locked so the list of guests can't change underneath. Returns who to email.
 * The caller trims and checks the note's length.
 */
export async function postHostMessage(
  db: Database,
  { eventId, hostId, body, now }: { eventId: string; hostId: string; body: string; now: Date },
): Promise<{ ok: true; guestIds: string[] } | { ok: false; reason: "not-host" }> {
  if (!hostId) throw new Error("postHostMessage needs the host's id");
  return db.transaction(async (tx) => {
    const current = await lockHostedEvent(tx, { eventId, hostId });
    if (!current) return { ok: false, reason: "not-host" };
    await tx.insert(hostMessages).values({ eventId, hostId, body, createdAt: now });
    const guestIds = await liveGuestIds(tx, { eventId, now });
    for (const userId of guestIds) await notify(tx, { userId, kind: "host_message", eventId });
    return { ok: true, guestIds };
  });
}

/** How many of a host's messages the event page shows. */
export const HOST_MESSAGES_SHOWN = 3;

/** The host's latest messages about an event, newest first. */
export async function latestHostMessages(
  db: Database,
  eventId: string,
  limit: number = HOST_MESSAGES_SHOWN,
): Promise<Pick<HostMessageRow, "id" | "body" | "createdAt">[]> {
  if (!isUuid(eventId)) return [];
  return db
    .select({ id: hostMessages.id, body: hostMessages.body, createdAt: hostMessages.createdAt })
    .from(hostMessages)
    .where(eq(hostMessages.eventId, eventId))
    .orderBy(desc(hostMessages.createdAt), desc(hostMessages.id))
    .limit(limit);
}

import { and, asc, eq, isNotNull, isNull, lte, ne, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, users, type BookingStatus, type EventRow } from "@/lib/db/schema";
import type { BookingState } from "@/lib/bookings/rules";
import { hostBannedSql } from "@/lib/admin/ban-sql";
import { asShownNow } from "@/lib/events/shown-now";
import { partnerPausedSql } from "@/lib/organizations/paused-sql";

/**
 * SQL twin of `isLiveBooking` (lib/bookings/rules.ts) for the booking table aliased `alias`:
 * confirmed, or pending and still inside its hold. A test checks the two agree.
 */
export function liveBookingSql(alias: string, now: Date): SQL<boolean> {
  const a = sql.raw(alias);
  return sql<boolean>`(${a}.status = 'confirmed' or (${a}.status = 'pending' and (${a}.hold_expires_at is null or ${a}.hold_expires_at > ${now})))`;
}

/** The guests with a Meda account: the only ones Meda can notify or email. */
export function accountIds(rows: readonly { userId: string | null }[]): string[] {
  return rows.flatMap((row) => (row.userId === null ? [] : [row.userId]));
}

/** The fields of an event that booking decisions need. */
export type BookableEvent = Pick<
  EventRow,
  "id" | "organizerId" | "organizationId" | "startsAt" | "durationMinutes" | "priceSantim" | "payment" | "capacity" | "title" | "venue" | "area" | "cancelledAt" | "groupId" | "membersOnly" | "visibility" | "salesPausedAt" | "reviewHeldAt" | "spaceId" | "isRental"
> & {
  /** An admin banned the host (issue #80): the event is hidden and can't be booked. */
  hostBanned?: boolean;
  /** An admin paused the partner running it (MED-18): no new bookings. */
  partnerPaused?: boolean;
};

/**
 * Reads the event and locks its row until the transaction ends, so two people booking the last
 * spot at once queue up instead of both getting it. Call inside `db.transaction`. Every event counts
 * as private while the public side is off (`asShownNow`).
 */
export async function lockEventForBooking(tx: Database, eventId: string): Promise<BookableEvent | null> {
  const [row] = await tx
    .select({
      id: events.id,
      organizerId: events.organizerId,
      organizationId: events.organizationId,
      startsAt: events.startsAt,
      durationMinutes: events.durationMinutes,
      priceSantim: events.priceSantim,
      payment: events.payment,
      capacity: events.capacity,
      title: events.title,
      venue: events.venue,
      area: events.area,
      cancelledAt: events.cancelledAt,
      groupId: events.groupId,
      membersOnly: events.membersOnly,
      visibility: events.visibility,
      salesPausedAt: events.salesPausedAt,
      reviewHeldAt: events.reviewHeldAt,
      spaceId: events.spaceId,
      isRental: events.isRental,
      hostBanned: hostBannedSql(),
      partnerPaused: partnerPausedSql(),
    })
    .from(events)
    .where(eq(events.id, eventId))
    .for("update");
  return row ? asShownNow(tx, row) : null;
}

/** How many paid bookings the person holds at `now` without having paid, at events other than `exceptEventId`. */
export async function countUnpaidHolds(db: Database, { userId, exceptEventId, now }: { userId: string; exceptEventId: string; now: Date }): Promise<number> {
  const [row] = await db
    .select({ holds: sql<number>`count(*)::int` })
    .from(bookings)
    .where(and(eq(bookings.userId, userId), eq(bookings.status, "pending"), ne(bookings.eventId, exceptEventId), liveBookingSql("bookings", now)));
  return row.holds;
}

/** Makes this person's bookings at different events wait for each other. Take it after the event's lock. */
export async function lockGuest(tx: Database, userId: string): Promise<void> {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("no key update");
}

/** Spots held at `now` by live bookings for the event, leaving out the booking being changed, if any. */
export async function liveSpotsTaken(
  db: Database,
  { eventId, exceptBookingId, now }: { eventId: string; exceptBookingId?: string; now: Date },
): Promise<number> {
  // The table's own name works as the alias: Drizzle reads one table here without aliasing it.
  const [row] = await db
    .select({ taken: sql<number>`coalesce(sum(${bookings.spots}), 0)::int` })
    .from(bookings)
    .where(and(eq(bookings.eventId, eventId), exceptBookingId ? ne(bookings.id, exceptBookingId) : undefined, liveBookingSql("bookings", now)));
  return Number(row?.taken ?? 0);
}

/**
 * `checkedInAt`: when the host checked the guest in at the door, or null. `paidToPartnerSantim`: what
 * the partner recorded as paid to it directly (MED-35).
 */
export type MyBooking = BookingState & { id: string; spots: number; checkedInAt: Date | null; paidToPartnerSantim: number };

/** The person's booking row for the event, in whatever state, or null. */
export async function findBooking(
  db: Database,
  { eventId, userId }: { eventId: string; userId: string },
): Promise<MyBooking | null> {
  if (!userId) throw new Error("findBooking needs the person's id");
  const [row] = await db
    .select({
      id: bookings.id,
      spots: bookings.spots,
      status: bookings.status,
      holdExpiresAt: bookings.holdExpiresAt,
      checkedInAt: bookings.checkedInAt,
      paidToPartnerSantim: sql<number>`coalesce((select d.amount_santim from ${directPayments} as d where d.booking_id = ${bookings}.id and d.undone_at is null), 0)::int`,
    })
    .from(bookings)
    .where(and(eq(bookings.eventId, eventId), eq(bookings.userId, userId)));
  return row ?? null;
}

/**
 * Writes the person's booking. There is one row per person per event, so booking again after a
 * cancellation or an expired hold reuses the old row. Returns the row's id.
 */
export async function saveBooking(
  db: Database,
  {
    eventId,
    userId,
    spots,
    status,
    holdExpiresAt,
    now,
  }: { eventId: string; userId: string; spots: number; status: BookingStatus; holdExpiresAt: Date | null; now: Date },
): Promise<string> {
  if (!userId) throw new Error("saveBooking needs the person's id");
  const [row] = await db
    .insert(bookings)
    .values({ eventId, userId, spots, status, holdExpiresAt, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [bookings.eventId, bookings.userId],
      set: { spots, status, holdExpiresAt, cancelledAt: null, checkedInAt: null, createdAt: now, updatedAt: now },
    })
    .returning({ id: bookings.id });
  return row.id;
}

/**
 * Marks the person's booking cancelled; its spots go back. A guest who has already been checked
 * in can't cancel (their spots are in use and their ticket was used), so this returns false and
 * changes nothing when the booking has an arrival recorded, even one recorded a moment ago.
 */
export async function markBookingCancelled(
  db: Database,
  { eventId, userId, now }: { eventId: string; userId: string; now: Date },
): Promise<boolean> {
  if (!userId) throw new Error("markBookingCancelled needs the person's id");
  const updated = await db
    .update(bookings)
    .set({ status: "cancelled", holdExpiresAt: null, cancelledAt: now, updatedAt: now })
    .where(and(eq(bookings.eventId, eventId), eq(bookings.userId, userId), isNull(bookings.checkedInAt)))
    .returning({ id: bookings.id });
  return updated.length > 0;
}

export type BookingRecord = Omit<MyBooking, "paidToPartnerSantim"> & { eventId: string; /** Null when a partner added it by hand. */ userId: string | null; contactId: string | null };

/** A booking by its id, or null. */
export async function findBookingById(db: Database, bookingId: string): Promise<BookingRecord | null> {
  const [row] = await db
    .select({
      id: bookings.id,
      eventId: bookings.eventId,
      userId: bookings.userId,
      contactId: bookings.contactId,
      spots: bookings.spots,
      status: bookings.status,
      holdExpiresAt: bookings.holdExpiresAt,
      checkedInAt: bookings.checkedInAt,
    })
    .from(bookings)
    .where(eq(bookings.id, bookingId));
  return row ?? null;
}

/** Events with at least one paid hold that has lapsed unpaid by `now`, oldest lapse first. */
export async function eventsWithLapsedHolds(db: Database, { now, limit }: { now: Date; limit: number }): Promise<string[]> {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`limit must be a positive whole number, got ${limit}`);
  const rows = await db
    .select({ eventId: bookings.eventId, lapsed: sql`min(${bookings.holdExpiresAt})` })
    .from(bookings)
    .where(and(eq(bookings.status, "pending"), isNotNull(bookings.holdExpiresAt), lte(bookings.holdExpiresAt, now)))
    .groupBy(bookings.eventId)
    .orderBy(asc(sql`min(${bookings.holdExpiresAt})`))
    .limit(limit);
  return rows.map((row) => row.eventId);
}

/**
 * Ends the event's lapsed holds: their bookings become `cancelled` as of when the hold ended, so
 * the guest can book again. Returns the people whose hold this call ended (from `returning`, so
 * two runs at once can't both end, and notify about, the same hold). Call under the event's lock.
 */
export async function releaseLapsedHolds(tx: Database, { eventId, now }: { eventId: string; now: Date }): Promise<string[]> {
  const rows = await tx
    .update(bookings)
    .set({ status: "cancelled", cancelledAt: sql`${bookings.holdExpiresAt}`, updatedAt: now })
    .where(and(eq(bookings.eventId, eventId), eq(bookings.status, "pending"), isNotNull(bookings.holdExpiresAt), lte(bookings.holdExpiresAt, now)))
    .returning({ userId: bookings.userId });
  return accountIds(rows);
}

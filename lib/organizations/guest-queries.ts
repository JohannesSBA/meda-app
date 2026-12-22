import { and, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import { liveBookingSql } from "@/lib/bookings/queries";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationContacts, userProfiles, type BookingStatus, type DirectPaymentRow, type EventRow, type OrganizationContactRow } from "@/lib/db/schema";
import { finishedSql } from "@/lib/events/queries";
import { escapeLike } from "@/lib/events/search";
import { guestSearch } from "@/lib/organizations/guest-search";
import { pageWindow, toPage, type Page } from "@/lib/pagination";
import { bookingPaidSantimSql, standingPayment } from "@/lib/payments/direct";
import { guestNameSql } from "@/lib/people/queries";

/** A partner's guests and what each of them booked (MED-36). Every query is limited to one partner's events. */

const guestIdSql = sql<string>`coalesce(${bookings.userId}, ${bookings.contactId}::text)`;

/** Leaves out holds that ran out before the guest paid: they never became a booking. */
function everBookedSql(now: Date): SQL {
  return or(isNull(bookings.holdExpiresAt), liveBookingSql("bookings", now)) as SQL;
}

/**
 * Booked, but not checked in by the end. Only at events where someone was checked in: a team that
 * didn't check anyone in can't tell who stayed away.
 */
function noShowSql(now: Date): SQL<boolean> {
  return sql<boolean>`(
    ${bookings.status} = 'confirmed' and ${bookings.checkedInAt} is null and ${finishedSql(now)}
    and exists (select 1 from ${bookings} as arrived where arrived.event_id = ${events}.id and arrived.checked_in_at is not null)
  )`;
}

export type WorkspaceGuest = {
  /** Their account, or the contact the partner saved. */
  id: string;
  /** Set for a guest the partner added by hand. */
  contactId: string | null;
  /** Null when Meda doesn't know it, or when the partner erased the contact's details. */
  name: string | null;
  phone: string | null;
  /** Bookings that weren't cancelled, and their spots. */
  events: number;
  spots: number;
  arrived: number;
  noShows: number;
  paidSantim: number;
  lastEventAt: Date;
};

function guestRows(db: Database, { organizationId, matching, now }: { organizationId: string; matching?: SQL; now: Date }) {
  const live = liveBookingSql("bookings", now);
  return db
    .select({
      id: guestIdSql,
      contactId: bookings.contactId,
      name: guestNameSql,
      phone: organizationContacts.phone,
      events: sql<number>`(count(*) filter (where ${live}))::int`,
      spots: sql<number>`coalesce(sum(${bookings.spots}) filter (where ${live}), 0)::int`,
      arrived: sql<number>`count(${bookings.checkedInAt})::int`,
      noShows: sql<number>`(count(*) filter (where ${noShowSql(now)}))::int`,
      paidSantim: sql<number>`sum(${bookingPaidSantimSql})`.mapWith(Number),
      lastEventAt: sql<Date>`max(${events.startsAt})`.mapWith(events.startsAt),
    })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .leftJoin(directPayments, standingPayment)
    .leftJoin(userProfiles, eq(userProfiles.userId, bookings.userId))
    .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .where(and(eq(events.organizationId, organizationId), everBookedSql(now), matching))
    .groupBy(bookings.userId, userProfiles.name, bookings.contactId, organizationContacts.name, organizationContacts.phone);
}

/** Matches the guest's name or phone number, or everyone for an empty query. */
function matchingSql(query: string): SQL | undefined {
  const { words, phoneDigits } = guestSearch(query);
  if (words.length === 0) return undefined;
  return or(
    and(...words.map((word) => sql`${guestNameSql} ilike ${`%${escapeLike(word)}%`}`)),
    phoneDigits ? ilike(organizationContacts.phone, `%${phoneDigits}%`) : undefined,
  );
}

/** Everyone who has booked with the partner, by name; those without one last. */
export async function listWorkspaceGuests(
  db: Database,
  { organizationId, query, page, now }: { organizationId: string; query: string; page: number; now: Date },
): Promise<Page<WorkspaceGuest>> {
  const { limit, offset } = pageWindow(page);
  const rows = await guestRows(db, { organizationId, matching: matchingSql(query), now })
    .orderBy(sql`lower(${guestNameSql}) asc nulls last`, bookings.userId, bookings.contactId)
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}

export type GuestContact = Pick<OrganizationContactRow, "id" | "name" | "phone" | "email" | "notes">;
export type GuestDetails = WorkspaceGuest & { /** What the partner saved about a guest it added by hand. */ contact: GuestContact | null };

/** One guest of the partner, or null when they never booked with it. */
export async function findWorkspaceGuest(
  db: Database,
  { organizationId, guestId, now }: { organizationId: string; guestId: string; now: Date },
): Promise<GuestDetails | null> {
  const [guest] = await guestRows(db, { organizationId, matching: sql`${guestIdSql} = ${guestId}`, now });
  if (!guest) return null;
  if (!guest.contactId) return { ...guest, contact: null };
  const { id, name, phone, email, notes } = organizationContacts;
  const [contact] = await db.select({ id, name, phone, email, notes }).from(organizationContacts).where(eq(id, guest.contactId));
  return { ...guest, contact };
}

export type GuestBooking = {
  id: string;
  spots: number;
  status: BookingStatus;
  holdExpiresAt: Date | null;
  checkedInAt: Date | null;
  noShow: boolean;
  paidSantim: number;
  /** How they paid the partner, when they paid it directly. */
  method: DirectPaymentRow["method"] | null;
  event: Pick<EventRow, "id" | "title" | "startsAt" | "priceSantim">;
};

/** Every event the guest booked with the partner, cancelled bookings too, latest event first. */
export async function listGuestBookings(
  db: Database,
  { organizationId, guestId, page, now }: { organizationId: string; guestId: string; page: number; now: Date },
): Promise<Page<GuestBooking>> {
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select({
      id: bookings.id,
      spots: bookings.spots,
      status: bookings.status,
      holdExpiresAt: bookings.holdExpiresAt,
      checkedInAt: bookings.checkedInAt,
      noShow: noShowSql(now),
      paidSantim: bookingPaidSantimSql,
      method: directPayments.method,
      event: { id: events.id, title: events.title, startsAt: events.startsAt, priceSantim: events.priceSantim },
    })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .leftJoin(directPayments, standingPayment)
    .where(and(eq(events.organizationId, organizationId), everBookedSql(now), sql`${guestIdSql} = ${guestId}`))
    .orderBy(desc(events.startsAt), events.id)
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}

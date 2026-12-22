import { and, asc, eq, isNull } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, events, organizationContacts, userProfiles, type EventRow } from "@/lib/db/schema";
import { guestNameSql } from "@/lib/people/queries";
import { isUuid } from "@/lib/uuid";

export type Ticket = {
  bookingId: string;
  spots: number;
  checkedInAt: Date | null;
  event: Pick<EventRow, "id" | "title" | "kind" | "venue" | "area" | "startsAt" | "durationMinutes">;
};

/** The person's confirmed booking as a ticket, or null (not theirs, not confirmed, or no such booking). */
export async function getTicket(db: Database, { bookingId, userId }: { bookingId: string; userId: string }): Promise<Ticket | null> {
  if (!userId) throw new Error("getTicket needs the person's id");
  if (!isUuid(bookingId)) return null;
  const [row] = await db
    .select({
      bookingId: bookings.id,
      spots: bookings.spots,
      checkedInAt: bookings.checkedInAt,
      event: {
        id: events.id,
        title: events.title,
        kind: events.kind,
        venue: events.venue,
        area: events.area,
        startsAt: events.startsAt,
        durationMinutes: events.durationMinutes,
      },
    })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .where(and(eq(bookings.id, bookingId), eq(bookings.userId, userId), eq(bookings.status, "confirmed")));
  return row ?? null;
}

export type Guest = { bookingId: string; name: string | null; spots: number; checkedInAt: Date | null };

/** Everyone confirmed for the event, by name (people Meda has no name for last). */
export async function listGuests(db: Database, eventId: string): Promise<Guest[]> {
  return db
    .select({ bookingId: bookings.id, name: guestNameSql, spots: bookings.spots, checkedInAt: bookings.checkedInAt })
    .from(bookings)
    .leftJoin(userProfiles, eq(userProfiles.userId, bookings.userId))
    .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .where(and(eq(bookings.eventId, eventId), eq(bookings.status, "confirmed")))
    .orderBy(asc(guestNameSql), asc(bookings.createdAt));
}

/** The booking with its check-in state, or null. */
export async function findForCheckIn(db: Database, bookingId: string) {
  if (!isUuid(bookingId)) return null;
  const [row] = await db
    .select({ id: bookings.id, eventId: bookings.eventId, status: bookings.status, checkedInAt: bookings.checkedInAt, spots: bookings.spots, name: guestNameSql })
    .from(bookings)
    .leftJoin(userProfiles, eq(userProfiles.userId, bookings.userId))
    .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .where(eq(bookings.id, bookingId));
  return row ?? null;
}

/** Marks the booking checked in, unless it already was (the first time is kept). */
/**
 * Records the arrival unless one is already recorded. Returns true only for the call that set it,
 * so two hosts scanning the same ticket at once can't both admit it.
 */
export async function markCheckedIn(db: Database, { bookingId, now }: { bookingId: string; now: Date }): Promise<boolean> {
  const updated = await db
    .update(bookings)
    .set({ checkedInAt: now, updatedAt: now })
    .where(and(eq(bookings.id, bookingId), eq(bookings.status, "confirmed"), isNull(bookings.checkedInAt)))
    .returning({ id: bookings.id });
  return updated.length > 0;
}

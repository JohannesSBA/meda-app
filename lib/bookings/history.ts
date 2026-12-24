import { and, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { sortHistory, type BookingChange, type BookingWas, type HistoryEntry } from "@/lib/bookings/history-rules";
import type { Database } from "@/lib/db/client";
import { bookingChanges, bookings, directPayments, events, users } from "@/lib/db/schema";

/** Who in a partner's team made, changed or cancelled a booking, and who recorded its payments (MED-62). */

/** Saves one step. Call it in the transaction that makes the change. */
export async function recordBookingChange(tx: Database, { bookingId, action, actorId, was = null, now }: { bookingId: string; action: BookingChange; actorId: string; was?: BookingWas | null; now: Date }): Promise<void> {
  await tx.insert(bookingChanges).values({ bookingId, action, was, changedBy: actorId, createdAt: now });
}

/** Everything the team did to the event's bookings, oldest first, by booking. Limited to one partner's events. */
export async function listBookingHistory(db: Database, { organizationId, eventId }: { organizationId: string; eventId: string }): Promise<Map<string, HistoryEntry[]>> {
  const undoer = alias(users, "undoer");
  const ofEvent = and(eq(events.id, eventId), eq(events.organizationId, organizationId));
  const [changes, paid] = await Promise.all([
    db
      .select({ bookingId: bookingChanges.bookingId, action: bookingChanges.action, was: bookingChanges.was, at: bookingChanges.createdAt, by: users.name })
      .from(bookingChanges)
      .innerJoin(bookings, eq(bookings.id, bookingChanges.bookingId))
      .innerJoin(events, eq(events.id, bookings.eventId))
      .leftJoin(users, eq(users.id, bookingChanges.changedBy))
      .where(ofEvent),
    db
      .select({ bookingId: directPayments.bookingId, amountSantim: directPayments.amountSantim, at: directPayments.createdAt, by: users.name, undoneAt: directPayments.undoneAt, undoneBy: undoer.name })
      .from(directPayments)
      .innerJoin(events, eq(events.id, directPayments.eventId))
      .leftJoin(users, eq(users.id, directPayments.recordedBy))
      .leftJoin(undoer, eq(undoer.id, directPayments.undoneBy))
      .where(ofEvent),
  ]);
  const payments = paid.flatMap(({ bookingId, amountSantim, at, by, undoneAt, undoneBy }): HistoryEntry[] => {
    // The guest deleted their account, and the booking with it.
    if (bookingId === null) return [];
    const recorded: HistoryEntry = { bookingId, action: "paid", amountSantim, at, by };
    return undoneAt ? [recorded, { bookingId, action: "undone", amountSantim, at: undoneAt, by: undoneBy }] : [recorded];
  });
  return Map.groupBy(sortHistory([...changes, ...payments]), (entry) => entry.bookingId);
}

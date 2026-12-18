import type { Database } from "@/lib/db/client";
import { eventsWithLapsedHolds, lockEventForBooking, releaseLapsedHolds } from "@/lib/bookings/queries";
import { notify } from "@/lib/notifications/queries";

/** At most this many events are handled per run, so one run stays short; the next run picks up the rest. */
export const LAPSED_HOLD_EVENTS_PER_RUN = 200;

/**
 * Ends paid holds that lapsed unpaid (issue #64) and tells each guest, one event at a time.
 * Each event is its own transaction that locks the event row first, like booking, cancelling and
 * settling a payment do, so this can't deadlock with them. A guest isn't told about an event
 * that was cancelled: they already heard about that. Safe to run at any time, as often as wanted.
 */
export async function endLapsedHolds(db: Database, { now, limit = LAPSED_HOLD_EVENTS_PER_RUN }: { now: Date; limit?: number }): Promise<{ events: number; holds: number }> {
  const eventIds = await eventsWithLapsedHolds(db, { now, limit });
  let holds = 0;
  for (const eventId of eventIds) {
    holds += await db.transaction(async (tx) => {
      const event = await lockEventForBooking(tx, eventId);
      if (!event) return 0;
      const guests = await releaseLapsedHolds(tx, { eventId, now });
      if (event.cancelledAt === null) {
        for (const userId of guests) await notify(tx, { userId, kind: "hold_expired", eventId });
      }
      return guests.length;
    });
  }
  return { events: eventIds.length, holds };
}

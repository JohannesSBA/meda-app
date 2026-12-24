import { lockEventForBooking, type BookableEvent } from "@/lib/bookings/queries";
import type { Database } from "@/lib/db/client";
import { lockEventActor } from "@/lib/events/access";
import { runsEvent } from "@/lib/events/rules";
import { isUuid } from "@/lib/uuid";

export type PartnerEvent = BookableEvent & { organizationId: string };

/** The event, locked, when `actorId` takes bookings for the partner it belongs to: before they change a booking, its payment or the event's notes. */
export async function lockPartnerEvent(tx: Database, { eventId, actorId }: { eventId: string; actorId: string }): Promise<PartnerEvent | null> {
  if (!isUuid(eventId)) return null;
  const actor = await lockEventActor(tx, actorId);
  const event = await lockEventForBooking(tx, eventId);
  if (!event || event.organizationId === null || !runsEvent(event, actor, "takeBookings")) return null;
  return { ...event, organizationId: event.organizationId };
}

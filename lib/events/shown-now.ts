import type { Database } from "@/lib/db/client";
import type { EventRow } from "@/lib/db/schema";
import { readFeatureFlag } from "@/lib/feature-flags/queries";

/**
 * The event as people may treat it now. While the public side is off (`public_marketplace`, MED-59)
 * every event counts as private, whatever its host chose, so the rules for private events decide who
 * opens, books and reports it. Never save the result: the host's own choice must survive the switch.
 */
export async function asShownNow<Event extends Pick<EventRow, "visibility">>(db: Database, event: Event): Promise<Event> {
  if (event.visibility === "private" || (await readFeatureFlag(db, "public_marketplace"))) return event;
  return { ...event, visibility: "private" };
}

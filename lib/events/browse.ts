import "server-only";
import { io } from "next/cache";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { toEventCardBatch, type EventCardBatch } from "@/lib/events/cards";
import { formatEventCursor, type EventCursor } from "@/lib/events/cursor";
import { eventFilterParams, type EventFilters } from "@/lib/events/filters";
import { listHostedEvents, searchEvents, type HostedView } from "@/lib/events/queries";
import { loadCovers } from "@/lib/pictures/service";

/** The lists of event cards people scroll through. The page loads the first batch, the matching route the rest. */

type Search = { query: string; filters: EventFilters; after: EventCursor | null };

export const loadSearchCards = withErrorReporting(
  ({ query, filters, after }: Search) => ({
    operation: "events.search",
    details: { query, after: after && formatEventCursor(after), filters: Object.fromEntries(eventFilterParams(filters)) },
  }),
  async (search: Search): Promise<EventCardBatch> => {
    // Results depend on the current time: read it per request, never in a prerender.
    await io();
    const batch = await searchEvents(getDb(), { ...search, now: new Date() });
    return toEventCardBatch(batch, await loadCovers({ kind: "event", ids: batch.items.map(({ id }) => id) }));
  },
);

type Hosted = { hostId: string; view: HostedView; after: EventCursor | null };

/** The public events a person hosts, for their public profile. */
export const loadHostedCards = withErrorReporting(
  ({ hostId, view, after }: Hosted) => ({ operation: "events.hosted", details: { hostId, view, after: after && formatEventCursor(after) } }),
  async (hosted: Hosted): Promise<EventCardBatch> => {
    await io();
    const batch = await listHostedEvents(getDb(), { ...hosted, now: new Date() });
    return toEventCardBatch(batch, await loadCovers({ kind: "event", ids: batch.items.map(({ id }) => id) }));
  },
);

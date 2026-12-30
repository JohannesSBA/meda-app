import "server-only";
import { io } from "next/cache";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { toEventCardBatch, type EventCardBatch } from "@/lib/events/cards";
import { formatEventCursor, type EventCursor } from "@/lib/events/cursor";
import { eventFilterParams, type EventFilters } from "@/lib/events/filters";
import { countGoing, listHostedEvents, searchEvents, type HostedView } from "@/lib/events/queries";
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
    const ids = batch.items.map(({ id }) => id);
    const [covers, going] = await Promise.all([loadCovers({ kind: "event", ids }), countGoing(getDb(), ids)]);
    return toEventCardBatch(batch, covers, going);
  },
);

type Hosted = { hostId: string; view: HostedView; after: EventCursor | null };

/** The public events a person hosts, for their public profile. */
export const loadHostedCards = withErrorReporting(
  ({ hostId, view, after }: Hosted) => ({ operation: "events.hosted", details: { hostId, view, after: after && formatEventCursor(after) } }),
  async (hosted: Hosted): Promise<EventCardBatch> => {
    await io();
    const batch = await listHostedEvents(getDb(), { ...hosted, now: new Date() });
    const ids = batch.items.map(({ id }) => id);
    const [covers, going] = await Promise.all([loadCovers({ kind: "event", ids }), hosted.view === "upcoming" ? countGoing(getDb(), ids) : undefined]);
    return toEventCardBatch(batch, covers, going);
  },
);

/** How many are going to each of these events, for cards that don't come from a list here. */
export const loadGoing = withErrorReporting({ operation: "events.going" }, async (eventIds: readonly string[]) => countGoing(getDb(), eventIds));

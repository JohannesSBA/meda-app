import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { parseEventFilters } from "@/lib/events/filters";
import { toMapPin } from "@/lib/events/map-pins";
import { listEventsInArea } from "@/lib/events/queries";
import { MAP_EVENTS_LIMIT, parseBounds } from "@/lib/maps/bounds";
import { isPublicSideOpen, refuseOutsidePublicSide } from "@/lib/public-side";

/**
 * Upcoming events inside the map's visible area (`?bbox=south,west,north,east`), for the map view
 * (issue #28), narrowed by the same filters as the list (lib/events/filters.ts, issue #63). Public, like browsing. Answers 400 for a missing, malformed or too-wide area.
 */
export const GET = withErrorReporting(
  { operation: "events.in_area" },
  async (request: Request): Promise<Response> => {
    const refused = await refuseOutsidePublicSide();
    if (refused) return refused;
    const params = new URL(request.url).searchParams;
    const bounds = parseBounds(params.get("bbox"));
    if (!bounds) {
      return Response.json({ error: "bbox must be south,west,north,east and at most 15 degrees wide" }, { status: 400 });
    }
    const events = await listEventsInArea(getDb(), {
      bounds,
      now: new Date(),
      limit: MAP_EVENTS_LIMIT,
      filters: parseEventFilters((name) => params.get(name)),
    });
    return Response.json(
      { events: events.map(toMapPin), truncated: events.length === MAP_EVENTS_LIMIT },
      // Spots left change as people book, so only shared caches keep it, and only briefly. Never what
      // an admin sees while the public side is off, or a cache would hand it to everyone.
      { headers: { "Cache-Control": (await isPublicSideOpen()) ? "public, max-age=0, s-maxage=30, stale-while-revalidate=30" : "no-store" } },
    );
  },
);

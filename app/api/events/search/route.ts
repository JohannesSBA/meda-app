import { withErrorReporting } from "@/lib/errors";
import { loadSearchCards } from "@/lib/events/browse";
import { AFTER_PARAM, parseEventCursor } from "@/lib/events/cursor";
import { parseEventFilters } from "@/lib/events/filters";
import { parseSearchQuery } from "@/lib/events/search";
import { refuseOutsidePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PARAM } from "@/lib/routes";

/**
 * The next cards of an event search, for the grid on /events as it scrolls: the page's own params
 * plus `after`, where the previous cards ended. Public, like browsing. Answers 400 without a valid
 * `after`, because starting over would show the same events twice.
 */
export const GET = withErrorReporting({ operation: "events.search_more" }, async (request: Request): Promise<Response> => {
  const refused = await refuseOutsidePublicSide();
  if (refused) return refused;
  const params = new URL(request.url).searchParams;
  const after = parseEventCursor(params.get(AFTER_PARAM));
  if (!after) return Response.json({ error: `${AFTER_PARAM} must be where the previous events ended` }, { status: 400 });
  const batch = await loadSearchCards({
    query: parseSearchQuery(params.get(EVENT_SEARCH_PARAM) ?? undefined),
    filters: parseEventFilters((name) => params.get(name)),
    after,
  });
  return Response.json(batch, { headers: { "Cache-Control": "no-store" } });
});

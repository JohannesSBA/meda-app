import { withErrorReporting } from "@/lib/errors";
import { loadHostedCards } from "@/lib/events/browse";
import { AFTER_PARAM, parseEventCursor } from "@/lib/events/cursor";
import { isPersonId, parseHostedView, HOSTED_VIEW_PARAM } from "@/lib/people/rules";
import { refuseOutsidePublicSide } from "@/lib/public-side";

/** The next cards of a host's public events, for the grid on their profile as it scrolls. Public, like the profile. */
export const GET = withErrorReporting(
  { operation: "people.more_events" },
  async (request: Request, { params }: RouteContext<"/api/people/[userId]/events">): Promise<Response> => {
    const refused = await refuseOutsidePublicSide();
    if (refused) return refused;
    const { userId } = await params;
    const search = new URL(request.url).searchParams;
    const after = parseEventCursor(search.get(AFTER_PARAM));
    if (!isPersonId(userId) || !after) return Response.json({ error: `Expected a person's id and ${AFTER_PARAM}` }, { status: 400 });
    const batch = await loadHostedCards({ hostId: userId, view: parseHostedView(search.get(HOSTED_VIEW_PARAM)) ?? "upcoming", after });
    return Response.json(batch, { headers: { "Cache-Control": "no-store" } });
  },
);

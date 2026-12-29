import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { readAppUrl } from "@/lib/app-url";
import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { refusedByLimit } from "@/lib/limits/service";
import { parseArrivals, type ArrivalAnswer } from "@/lib/tickets/arrivals";
import { checkInGuest } from "@/lib/tickets/service";

const MAX_BODY_LENGTH = 16_384;

const answer = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * Records arrivals from a check-in screen (MED-91). A route and not a server action, because a phone
 * may send what it kept days later, from a build whose actions are gone. `error` in an answer is
 * for the person to read.
 */
export const POST = withErrorReporting({ operation: "tickets.api.check_in" }, async (request: Request, { params }: RouteContext<"/api/check-in/[eventId]">) => {
  // Not request.url: behind a proxy or in a container it holds the address the server listens on.
  if (request.headers.get("origin") !== readAppUrl()) return answer({}, 403);
  const user = await getSignedInUser();
  if (!user) return answer({}, 401);
  const blocked = await blockedWhileViewingAs();
  if (blocked) return answer({ error: blocked }, 403);
  const limited = await refusedByLimit("checkIn", { account: user.id });
  if (limited) return answer({ error: limited }, 429);

  // A phone that loses its internet halfway is what this route is for, not an error to report. It sends again.
  const text = await request.text().catch(() => "");
  const arrivals = text.length <= MAX_BODY_LENGTH ? parseArrivals(readJson(text)) : null;
  if (!arrivals) return answer({}, 400);

  const { eventId } = await params;
  const answers: ArrivalAnswer[] = [];
  // One at a time, each in its own transaction, so what was saved stays saved if a later one fails.
  for (const arrival of arrivals) {
    const result = await checkInGuest({ hostId: user.id, eventId, arrival, now: new Date() });
    if (result.ok) answers.push({ ...result, id: arrival.id, alreadyAt: result.alreadyAt?.toISOString() ?? null });
    else if (result.reason === "not-host") return answer({}, 404);
    else answers.push({ id: arrival.id, ok: false, reason: result.reason });
  }
  return answer({ answers });
});

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

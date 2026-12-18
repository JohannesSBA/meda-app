import { endLapsedHolds } from "@/lib/bookings/expire";
import { isCronRequest } from "@/lib/cron/auth";
import { getDb } from "@/lib/db/client";
import { logger, withErrorReporting } from "@/lib/errors";

/**
 * Ends paid holds that lapsed unpaid and tells each guest (issue #64). Called on a schedule with
 * `Authorization: Bearer $CRON_SECRET` (see docs/local-setup.md); anyone else gets a 401.
 */
export const GET = withErrorReporting({ operation: "cron.end_lapsed_holds" }, async (request: Request): Promise<Response> => {
  if (!isCronRequest(request, process.env.CRON_SECRET)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const result = await endLapsedHolds(getDb(), { now: new Date() });
  if (result.holds > 0) logger.info("cron.end_lapsed_holds", result);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
});

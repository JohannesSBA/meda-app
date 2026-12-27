import { isCronRequest } from "@/lib/cron/auth";
import { logger, withErrorReporting } from "@/lib/errors";
import { extendRunningSeries } from "@/lib/events/service";

/**
 * Adds the next dates of partners' recurring events, so there are always 12 weeks of them (MED-55).
 * Called daily by .github/workflows/extend-series.yml with `Authorization: Bearer $CRON_SECRET`;
 * safe to run again at any time.
 */
export const GET = withErrorReporting({ operation: "cron.extend_series" }, async (request: Request): Promise<Response> => {
  if (!isCronRequest(request, process.env.CRON_SECRET)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const result = await extendRunningSeries(new Date());
  if (result.added + result.waiting + result.failed > 0) logger.info("cron.extend_series", result);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
});

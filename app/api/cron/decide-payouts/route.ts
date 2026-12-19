import { isCronRequest } from "@/lib/cron/auth";
import { getDb } from "@/lib/db/client";
import { logger, withErrorReporting } from "@/lib/errors";
import { decideHeldPayouts } from "@/lib/payouts/decide";
import { readPayoutPolicy } from "@/lib/payouts/release";

/**
 * Decides the payouts Meda held for hosts whose events are over (issue #82): due, held for an
 * admin, or cancelled. Called hourly with `Authorization: Bearer $CRON_SECRET`; anyone else gets
 * a 401. It sends no money.
 */
export const GET = withErrorReporting({ operation: "cron.decide_payouts" }, async (request: Request): Promise<Response> => {
  if (!isCronRequest(request, process.env.CRON_SECRET)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const result = await decideHeldPayouts(getDb(), { now: new Date(), policy: readPayoutPolicy() });
  if (result.due + result.review + result.cancelled > 0) logger.info("cron.decide_payouts", result);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
});

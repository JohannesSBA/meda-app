import { isCronRequest } from "@/lib/cron/auth";
import { withErrorReporting } from "@/lib/errors";
import { deleteOldSecurityLog } from "@/lib/security-log/service";

/**
 * Deletes security records older than the privacy page says Meda keeps them (MED-47). Called daily by
 * .github/workflows/delete-old-security-log.yml with `Authorization: Bearer $CRON_SECRET`.
 */
export const GET = withErrorReporting({ operation: "cron.delete_old_security_log" }, async (request: Request): Promise<Response> => {
  if (!isCronRequest(request, process.env.CRON_SECRET)) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json(await deleteOldSecurityLog(), { headers: { "Cache-Control": "no-store" } });
});

import { isCronRequest } from "@/lib/cron/auth";
import { logger, withErrorReporting } from "@/lib/errors";
import { sweepPictures } from "@/lib/pictures/service";

/**
 * Deletes stored files of event and group pictures that no longer belong to anything (issue #78):
 * removed ones whose file didn't delete at once, and those of deleted groups. Called hourly by
 * .github/workflows/sweep-pictures.yml with `Authorization: Bearer $CRON_SECRET`.
 */
export const GET = withErrorReporting({ operation: "cron.sweep_pictures" }, async (request: Request): Promise<Response> => {
  if (!isCronRequest(request, process.env.CRON_SECRET)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const result = await sweepPictures();
  if (result.deleted > 0) logger.info("cron.sweep_pictures", result);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
});

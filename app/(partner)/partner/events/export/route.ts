import type { NextRequest } from "next/server";
import { withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import { tooManyTriesResponse } from "@/lib/limits/answer";
import { checkLimit } from "@/lib/limits/service";
import { parseEventsFilter } from "@/lib/organizations/event-filter";
import { eventsCsv } from "@/lib/organizations/events-csv";
import { may } from "@/lib/organizations/rules";
import { loadEventsToExport, requireWorkspace } from "@/lib/organizations/workspace";
import { addisAbabaDate } from "@/lib/time";

/** Downloads every event the list shows for the same address (MED-57). A paused partner can still take its records along. */
export const GET = withErrorReporting({ operation: "organizations.export_events_route" }, async (request: NextRequest): Promise<Response> => {
  const [workspace, locale] = await Promise.all([requireWorkspace("takeBookings"), getLocale()]);
  const limit = await checkLimit("exportEvents", { account: workspace.user.id });
  if (!limit.ok) return tooManyTriesResponse(limit.waitMinutes, locale);
  const now = new Date();
  const filter = parseEventsFilter(Object.fromEntries(request.nextUrl.searchParams));
  const events = await loadEventsToExport({ organizationId: workspace.organizationId, filter, now });
  return new Response(eventsCsv(events, { showsMoney: may(workspace, "seeReports"), locale }), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="events-${addisAbabaDate(now)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
});

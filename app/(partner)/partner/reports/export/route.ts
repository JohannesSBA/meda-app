import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";
import { withErrorReporting } from "@/lib/errors";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { tooManyTriesResponse } from "@/lib/limits/answer";
import { checkLimit } from "@/lib/limits/service";
import { loadSpaces, requireWorkspace } from "@/lib/organizations/workspace";
import { bookingsCsv, guestsCsv, paymentsCsv, summaryCsv } from "@/lib/partner-reports/csv";
import { parseReportFilter, REPORT_TABLES, type ReportFilter, type ReportTable } from "@/lib/partner-reports/filter";
import { loadReport, loadReportBookings, loadReportGuests, loadReportPayments } from "@/lib/partner-reports/service";

type TableRequest = { organizationId: string; filter: ReportFilter; now: Date };

async function tableCsv(what: ReportTable, request: TableRequest, locale: Locale): Promise<string> {
  switch (what) {
    case "summary": {
      const [report, spaces] = await Promise.all([loadReport(request), loadSpaces(request.organizationId)]);
      return summaryCsv(report, { filter: request.filter, pitchName: spaces.find(({ id }) => id === request.filter.spaceId)?.name ?? null, locale });
    }
    case "bookings":
      return bookingsCsv(await loadReportBookings(request), locale);
    case "unpaid":
      return bookingsCsv((await loadReportBookings(request)).filter(({ owedSantim }) => owedSantim > 0), locale);
    case "payments":
      return paymentsCsv(await loadReportPayments(request), locale);
    case "guests":
      return guestsCsv(await loadReportGuests(request), locale);
  }
}

/** Downloads one table of the report for the same days and pitch (MED-63). For the owner, also while the partner is paused. */
export const GET = withErrorReporting({ operation: "partner_reports.export_route" }, async (request: NextRequest): Promise<Response> => {
  const [workspace, locale] = await Promise.all([requireWorkspace(), getLocale()]);
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const what = REPORT_TABLES.find((table) => table === params.what);
  if (workspace.role !== "owner" || !what) notFound();
  const limit = await checkLimit("exportReport", { account: workspace.user.id });
  if (!limit.ok) return tooManyTriesResponse(limit.waitMinutes, locale);
  const now = new Date();
  const filter = parseReportFilter(params, now);
  const csv = await tableCsv(what, { organizationId: workspace.organizationId, filter, now }, locale);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${what}-${filter.from}-${filter.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
});

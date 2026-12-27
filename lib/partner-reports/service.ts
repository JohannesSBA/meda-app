import "server-only";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { bookingIncomeSantim, listMoneyEntries } from "@/lib/money/queries";
import { dayPeriod, moneyTotals } from "@/lib/money/rules";
import { addDays } from "@/lib/organizations/calendar";
import { listClosuresBetween, listSpaceHours } from "@/lib/organizations/space-setup";
import { loadSpaces } from "@/lib/organizations/workspace";
import type { ReportFilter } from "@/lib/partner-reports/filter";
import { listFirstVisits, listReportBookings, listReportEvents, listReportPayments, type ReportRequest } from "@/lib/partner-reports/queries";
import { bookingFigures, busyHours, pitchUse, reportGuests, revenueByPitch, revenueOverTime } from "@/lib/partner-reports/rules";

/** A partner's report (MED-63). Callers check who may see it. */

type LoadRequest = { organizationId: string; filter: ReportFilter; now: Date };

function reportRequest({ organizationId, filter }: LoadRequest): ReportRequest {
  return { organizationId, spaceId: filter.spaceId, period: dayPeriod(filter.from, addDays(filter.to, 1)) };
}

const context = (operation: string) => ({ organizationId, filter }: LoadRequest) => ({ operation, details: { organizationId, from: filter.from, to: filter.to } });

async function loadBookings(request: LoadRequest) {
  const query = reportRequest(request);
  const [bookings, firstVisits] = await Promise.all([listReportBookings(getDb(), { ...query, now: request.now }), listFirstVisits(getDb(), query)]);
  return { bookings, firstVisits, startsAt: query.period.startsAt };
}

/** Every figure of the report. */
export const loadReport = withErrorReporting(context("partner_reports.load"), async (request: LoadRequest) => {
  const query = reportRequest(request);
  const { filter } = request;
  const db = getDb();
  const spaces = (await loadSpaces(request.organizationId)).filter(({ id }) => filter.spaceId === null || id === filter.spaceId);
  const spaceIds = spaces.map(({ id }) => id);
  const [{ bookings, firstVisits, startsAt }, events, paidSantim, entries, hours, closures] = await Promise.all([
    loadBookings(request),
    listReportEvents(db, query),
    bookingIncomeSantim(db, query),
    listMoneyEntries(db, query),
    listSpaceHours(db, spaceIds),
    listClosuresBetween(db, { spaceIds, from: query.period.startsAt, to: query.period.endsAt }),
  ]);
  return {
    figures: bookingFigures(bookings, firstVisits, startsAt),
    money: moneyTotals(paidSantim, entries),
    overTime: revenueOverTime(bookings, filter),
    byPitch: revenueByPitch(bookings),
    use: pitchUse({ ...filter, spaces, hours, closures, events }),
    busy: busyHours(events, filter),
    unpaid: bookings.filter(({ owedSantim }) => owedSantim > 0),
  };
});
export type PartnerReport = Awaited<ReturnType<typeof loadReport>>;

export const loadReportBookings = withErrorReporting(context("partner_reports.bookings"), async (request: LoadRequest) => (await loadBookings(request)).bookings);

export const loadReportGuests = withErrorReporting(context("partner_reports.guests"), async (request: LoadRequest) => {
  const { bookings, firstVisits, startsAt } = await loadBookings(request);
  return reportGuests(bookings, firstVisits, startsAt);
});

export const loadReportPayments = withErrorReporting(context("partner_reports.payments"), (request: LoadRequest) => listReportPayments(getDb(), reportRequest(request)));

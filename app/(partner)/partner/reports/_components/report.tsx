import Link from "next/link";
import { FirstThingBlock } from "@/app/(partner)/partner/_components/first-thing-block";
import { BusyTable } from "@/app/(partner)/partner/reports/_components/busy-table";
import { Bar, Figures, ReportSection } from "@/app/(partner)/partner/reports/_components/figures";
import { ReportFilters } from "@/app/(partner)/partner/reports/_components/report-filters";
import { RevenueChart } from "@/app/(partner)/partner/reports/_components/revenue-chart";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { formatCount, formatDay, formatDayRange, formatEtb, formatHour, formatHours, formatShare, formatShortDate, formatTotal, weekdayName } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { loadFirstThing } from "@/lib/organizations/first-thing-service";
import { may } from "@/lib/organizations/rules";
import { loadSpaces, requireWorkspace } from "@/lib/organizations/workspace";
import { parseReportFilter, REPORT_TABLES, reportHref, type ReportFilter } from "@/lib/partner-reports/filter";
import { share, type Use } from "@/lib/partner-reports/rules";
import { loadReport, type PartnerReport } from "@/lib/partner-reports/service";
import { PARTNER_REPORTS_COPY } from "@/lib/partner-reports-copy";
import { slotName } from "@/lib/pitch-booking-copy";
import { PARTNER_ROUTES, partnerEventPath, partnerSettingPath } from "@/lib/routes";

/** Guests who still owe that the page itself lists; the download has them all. */
const UNPAID_SHOWN = 8;

type PartProps = { report: PartnerReport; locale: Locale };

function MoneyPart({ report: { figures, money }, isOnePitch, locale }: PartProps & { isOnePitch: boolean }) {
  const copy = PARTNER_REPORTS_COPY[locale].money;
  return (
    <ReportSection id="report-money" title={copy.title}>
      <Figures
        figures={[
          { label: copy.booked, value: formatTotal(figures.bookedSantim, locale) },
          { label: copy.paid, value: formatTotal(money.bookingsSantim, locale) },
          { label: copy.owed, value: formatTotal(figures.owedSantim, locale) },
          { label: copy.income, value: formatTotal(money.incomeSantim, locale) },
          { label: copy.expenses, value: formatTotal(money.expensesSantim, locale) },
          { label: copy.left, value: formatTotal(money.leftSantim, locale) },
        ]}
      />
      <p className="max-w-prose text-base text-muted">
        {copy.note}
        {isOnePitch ? ` ${copy.pitchNote}` : null}
      </p>
    </ReportSection>
  );
}

function BookingsPart({ report: { figures }, locale }: PartProps) {
  const copy = PARTNER_REPORTS_COPY[locale].bookings;
  const ofAll = (part: number | null) => (part === null ? undefined : copy.ofAll(formatShare(part, locale)));
  return (
    <ReportSection id="report-bookings" title={copy.title}>
      <Figures
        figures={[
          { label: copy.total, value: formatCount(figures.total, locale) },
          { label: copy.confirmed, value: formatCount(figures.confirmed, locale) },
          { label: copy.cancelled, value: formatCount(figures.cancelled, locale), detail: ofAll(figures.cancelledShare) },
          { label: copy.average, value: figures.averageSantim === null ? copy.none : formatTotal(figures.averageSantim, locale) },
          { label: copy.newGuests, value: formatCount(figures.newGuests, locale) },
          { label: copy.returning, value: formatCount(figures.returningGuests, locale), detail: ofAll(figures.returningShare) },
        ]}
      />
    </ReportSection>
  );
}

function PitchesPart({ report: { byPitch }, locale }: PartProps) {
  const copy = PARTNER_REPORTS_COPY[locale].pitches;
  const most = Math.max(1, ...byPitch.map(({ santim }) => santim));
  return (
    <ReportSection id="report-pitches" title={copy.title}>
      {byPitch.length === 0 ? <p className="text-base text-muted">{copy.empty}</p> : null}
      <ul className="grid gap-4">
        {byPitch.map(({ spaceId, name, santim, bookings }) => (
          <li key={spaceId ?? "none"} className="grid gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <p className="text-base font-semibold break-words">{name ?? copy.none}</p>
              <p className="text-base tabular-nums">
                <span className="font-semibold">{formatTotal(santim, locale)}</span> <span className="text-muted">· {copy.bookings(bookings)}</span>
              </p>
            </div>
            <Bar part={santim / most} />
          </li>
        ))}
      </ul>
    </ReportSection>
  );
}

function UsePart({ report: { use }, setsHours, locale }: PartProps & { setsHours: boolean }) {
  const copy = PARTNER_REPORTS_COPY[locale].use;
  const row = (label: string, { bookedMinutes, openMinutes }: Use) => {
    const part = share(bookedMinutes, openMinutes);
    return (
      <li key={label} className="grid gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <p className="text-base font-semibold">{label}</p>
          <p className="text-base tabular-nums">
            {part === null ? (
              <span className="text-muted">{copy.closed}</span>
            ) : (
              <>
                <span className="font-semibold">{formatShare(part, locale)}</span> <span className="text-muted">· {copy.hours(formatHours(bookedMinutes, locale), formatHours(openMinutes, locale))}</span>
              </>
            )}
          </p>
        </div>
        <Bar part={part ?? 0} />
      </li>
    );
  };
  return (
    <ReportSection id="report-use" title={copy.title}>
      {use ? (
        <>
          <ul className="grid gap-4">{(["all", "peak", "quiet"] as const).map((part) => row(copy[part], use[part]))}</ul>
          <p className="max-w-prose text-base text-muted">{copy.note}</p>
        </>
      ) : (
        <p className="max-w-prose text-base text-muted">
          {copy.noHours}{" "}
          {setsHours ? (
            <Link href={partnerSettingPath("pitches")} className={TEXT_LINK}>
              {copy.setHours}
            </Link>
          ) : null}
        </p>
      )}
    </ReportSection>
  );
}

/** The accountant sees who owes, but has no bookings to open (MED-64). */
function UnpaidPart({ report: { unpaid }, opensBookings, locale }: PartProps & { opensBookings: boolean }) {
  const copy = PARTNER_REPORTS_COPY[locale].unpaid;
  return (
    <ReportSection id="report-unpaid" title={copy.title}>
      {unpaid.length === 0 ? <p className="text-base text-muted">{copy.empty}</p> : null}
      <ul className="divide-y divide-rule border-rule not-empty:border-y">
        {unpaid.slice(0, UNPAID_SHOWN).map((booking) => {
          const row = "flex min-h-11 items-start justify-between gap-4 py-2.5";
          const words = (
            <>
              <span className="grid min-w-0">
                <span className="text-base font-semibold break-words">{booking.guestName ?? copy.noName}</span>
                <span className="text-sm break-words text-muted">
                  {slotName(booking, locale)} · {formatShortDate(booking.startsAt.toISOString(), locale)}
                </span>
              </span>
              <span className="text-base font-semibold whitespace-nowrap tabular-nums">{formatEtb(booking.owedSantim, locale)}</span>
            </>
          );
          return (
            <li key={booking.id}>
              {opensBookings ? (
                <Link href={partnerEventPath(booking.eventId)} className={`${row} hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-ink`}>
                  {words}
                </Link>
              ) : (
                <p className={row}>{words}</p>
              )}
            </li>
          );
        })}
      </ul>
      {unpaid.length > UNPAID_SHOWN ? <p className="text-base text-muted">{copy.more(unpaid.length - UNPAID_SHOWN)}</p> : null}
    </ReportSection>
  );
}

function Downloads({ filter, locale }: { filter: ReportFilter; locale: Locale }) {
  const copy = PARTNER_REPORTS_COPY[locale].downloads;
  return (
    <ReportSection id="report-downloads" title={copy.title}>
      <ul className="flex flex-wrap gap-x-6">
        {REPORT_TABLES.map((what) => (
          <li key={what}>
            {/* A plain link: the answer is a file, not a screen. */}
            <a href={reportHref(PARTNER_ROUTES.exportReport, filter, { what })} download className={`${TEXT_LINK} inline-flex min-h-11 items-center`}>
              {copy.tables[what]}
            </a>
          </li>
        ))}
      </ul>
      <p className="max-w-prose text-base text-muted">{copy.note}</p>
    </ReportSection>
  );
}

/** A partner's bookings, money and hours over some days (MED-63), for the owner and those they let see it (MED-64). */
export async function Report({ searchParams }: { searchParams: PageProps<"/partner/reports">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace("seeReports"), getLocale()]);
  const { organizationId } = workspace;
  const now = new Date();
  const filter = parseReportFilter(params, now);
  const [report, spaces] = await Promise.all([loadReport({ organizationId, filter, now }), loadSpaces(organizationId)]);
  const { figures, money } = report;
  const first = figures.total + money.incomeSantim + money.expensesSantim === 0 ? await loadFirstThing(workspace, "reports") : null;
  if (first) return <FirstThingBlock first={first} locale={locale} />;
  const copy = PARTNER_REPORTS_COPY[locale];
  const pitch = spaces.find(({ id }) => id === filter.spaceId);
  const { overTime, busy } = report;
  const hasRevenue = overTime.buckets.some(({ santim }) => santim > 0);
  return (
    <div className="grid gap-8">
      <ReportFilters key={reportHref("", filter)} filter={filter} spaces={spaces} locale={locale} />
      <section aria-labelledby="report-days" className="grid gap-10">
        <div>
          <h2 id="report-days" className="text-xl font-semibold">
            {filter.from === filter.to ? formatDay(filter.from, locale) : formatDayRange(filter.from, filter.to, locale)}
          </h2>
          {pitch ? <p className="text-base text-muted">{copy.onePitch(pitch.name)}</p> : null}
        </div>
        <MoneyPart report={report} isOnePitch={filter.spaceId !== null} locale={locale} />
        {filter.from === filter.to ? null : (
          <ReportSection id="report-time" title={`${copy.time.title[overTime.size]} (${copy.time.unit})`}>
            {hasRevenue ? <RevenueChart {...overTime} locale={locale} /> : <p className="text-base text-muted">{copy.time.empty}</p>}
          </ReportSection>
        )}
        <BookingsPart report={report} locale={locale} />
        <div className="grid gap-10 lg:grid-cols-2">
          <PitchesPart report={report} locale={locale} />
          <UsePart report={report} setsHours={may(workspace, "manageVenue")} locale={locale} />
        </div>
        <ReportSection id="report-busy" title={copy.busy.title}>
          {busy ? (
            <>
              <p className="max-w-prose text-base">{copy.busy.summary(weekdayName(busy.busiestWeekday, locale), formatHour(busy.busiestHour, locale))}</p>
              <BusyTable busy={busy} locale={locale} />
            </>
          ) : (
            <p className="text-base text-muted">{copy.busy.empty}</p>
          )}
        </ReportSection>
        <UnpaidPart report={report} opensBookings={may(workspace, "takeBookings")} locale={locale} />
        <Downloads filter={filter} locale={locale} />
      </section>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { dismissReportsAction } from "@/app/(app)/admin/reports/actions";
import { ActionButton } from "@/components/ui/action-button";
import { ActionLink } from "@/components/ui/action-link";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInUser } from "@/lib/auth/server";
import { formatShortDate, formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { parseReportNotice, REPORT_COPY } from "@/lib/report-copy";
import { loadReportedEvents } from "@/lib/reports/service";
import { ADMIN_ROUTES, eventPath } from "@/lib/routes";
import { UrlToast } from "@/components/ui/toaster";
import { REPORT_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";

const LINK =
  "tap-area rounded-sm text-lg font-semibold break-words text-ink underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const TAG = "inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold";

/** Events with open reports, each with its reports and Dismiss / Remove. Admins only (issue #85). */
export async function ReportsList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, user, locale] = await Promise.all([searchParams, getSignedInUser(), getLocale()]);
  // Signed out gets the same 404 as a non-admin: nothing says an admin page is here.
  if (!user || !(await isAdmin(user.id))) notFound();
  const copy = REPORT_COPY[locale];
  const admin = copy.admin;
  const notice = parseReportNotice(params.notice);
  const reported = await loadReportedEvents();
  const when = (date: Date) => `${formatShortDate(date.toISOString(), locale)}, ${formatTime(date.toISOString(), locale)}`;

  return (
    <section aria-label={admin.title} className="grid gap-5">
      {notice ? <UrlToast kind={REPORT_NOTICE_KINDS[notice]} text={admin.notices[notice]} param="notice" /> : null}

      {reported.length === 0 ? (
        <p className="max-w-prose border-t border-rule pt-6 text-base text-muted">{admin.empty}</p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {reported.map((event) => {
            const booked = event.reports.filter((report) => report.reporterBooked).length;
            return (
              <li key={event.eventId}>
                <article aria-label={event.title} className="grid gap-4 py-5 md:px-2">
                  <div className="grid min-w-0 gap-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <Link href={eventPath(event.eventId)} className={LINK}>
                        {event.title}
                      </Link>
                      {event.salesPausedAt ? <span className={`${TAG} bg-clay/15 text-ink`}>{admin.paused}</span> : null}
                    </p>
                    <p className="text-base text-muted">
                      {[when(event.startsAt), event.hostName ? admin.hostedBy(event.hostName) : admin.noHost].join(" · ")}
                    </p>
                    <p className="text-base font-medium">{admin.reportCount(event.reports.length, booked)}</p>
                  </div>
                  <ol className="grid gap-3">
                    {event.reports.map((report, index) => (
                      <li key={index} className="grid gap-0.5 border-l-2 border-rule pl-3">
                        <p className="text-base font-medium">{copy.reasons[report.reason]}</p>
                        {report.note ? <p className="text-base break-words whitespace-pre-line">{report.note}</p> : null}
                        <p className="text-sm text-muted">
                          {[admin.reporter(report.reporterName), report.reporterBooked ? admin.booked : null, when(report.createdAt)].filter(Boolean).join(" · ")}
                        </p>
                      </li>
                    ))}
                  </ol>
                  <div className="flex flex-wrap gap-2">
                    <form action={dismissReportsAction}>
                      <input type="hidden" name="eventId" value={event.eventId} />
                      <ActionButton type="submit" variant="quiet" aria-label={admin.dismissLabel(event.title)}>
                        {admin.dismiss}
                      </ActionButton>
                    </form>
                    {event.cancelledAt ? null : (
                      <ActionLink href={`${ADMIN_ROUTES.home}?${new URLSearchParams({ q: event.eventId })}`} aria-label={admin.removeLabel(event.title)}>
                        {admin.remove}
                      </ActionLink>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

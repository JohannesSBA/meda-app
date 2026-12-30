import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckIcon } from "@/app/(app)/_components/icons";
import { dismissReportsAction } from "@/app/(app)/admin/reports/actions";
import { ActionButton } from "@/components/ui/action-button";
import { EmptyState } from "@/components/ui/empty-state";
import { LONE_LINK } from "@/components/ui/link-styles";
import { ListRow } from "@/components/ui/list-row";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInUser } from "@/lib/auth/server";
import { formatShortDate, formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { parseReportNotice, REPORT_COPY } from "@/lib/report-copy";
import { loadReportedEvents } from "@/lib/reports/service";
import { ADMIN_ROUTES, eventPath } from "@/lib/routes";
import { UrlToast } from "@/components/ui/toaster";
import { REPORT_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";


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
        <EmptyState Icon={CheckIcon} title={ADMIN_COPY[locale].allDone} body={admin.empty} />
      ) : (
        <ul>
          {reported.map((event) => {
            const booked = event.reports.filter((report) => report.reporterBooked).length;
            return (
              <ListRow
                key={event.eventId}
                label={event.title}
                isOpen={reported.length === 1}
                onlyOneOf="reports"
                title={event.title}
                detail={admin.reportCount(event.reports.length, booked)}
                value={event.salesPausedAt ? admin.paused : null}
                opens={
                  <>
                    <p className="text-base text-muted">{[when(event.startsAt), event.hostName ? admin.hostedBy(event.hostName) : admin.noHost].join(" · ")}</p>
                  <ol className="grid w-full gap-2">
                    {event.reports.map((report, index) => (
                      <li key={index} className="grid gap-0.5 rounded-lg bg-raised px-4 py-3">
                        <p className="text-base font-medium">{copy.reasons[report.reason]}</p>
                        {report.note ? <p className="text-base break-words whitespace-pre-line">{report.note}</p> : null}
                        <p className="text-sm text-muted">
                          {[admin.reporter(report.reporterName), report.reporterBooked ? admin.booked : null, when(report.createdAt)].filter(Boolean).join(" · ")}
                        </p>
                      </li>
                    ))}
                  </ol>
                    <Link href={eventPath(event.eventId)} className={LONE_LINK}>
                      {ADMIN_COPY[locale].seeEvent}
                    </Link>
                    <form action={dismissReportsAction}>
                      <input type="hidden" name="eventId" value={event.eventId} />
                      <ActionButton type="submit" variant="quiet" aria-label={admin.dismissLabel(event.title)}>
                        {admin.dismiss}
                      </ActionButton>
                    </form>
                    {event.cancelledAt ? null : (
                      <Link href={`${ADMIN_ROUTES.home}?${new URLSearchParams({ q: event.eventId })}`} className={LONE_LINK} aria-label={admin.removeLabel(event.title)}>
                        {admin.remove}
                      </Link>
                    )}
                  </>
                }
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

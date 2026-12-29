import Link from "next/link";
import { notFound } from "next/navigation";
import { clearReviewAction } from "@/app/(app)/admin/reviews/actions";
import { ActionButton } from "@/components/ui/action-button";
import { ActionLink } from "@/components/ui/action-link";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInUser } from "@/lib/auth/server";
import { formatShortDate, formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { parseReviewNotice, REVIEW_COPY } from "@/lib/review-copy";
import { loadEventsInReview } from "@/lib/review/service";
import { ADMIN_ROUTES, eventPath } from "@/lib/routes";
import { UrlToast } from "@/components/ui/toaster";
import { REVIEW_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";

const LINK =
  "tap-area rounded-sm text-lg font-semibold break-words text-ink underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const TAG = "inline-flex items-center rounded-full bg-clay/15 px-2.5 py-0.5 text-sm font-semibold text-ink";

/** Held events, each with its red flags and Let it go live / Remove. Admins only (issue #86). */
export async function ReviewsList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, user, locale] = await Promise.all([searchParams, getSignedInUser(), getLocale()]);
  // Signed out gets the same 404 as a non-admin: nothing says an admin page is here.
  if (!user || !(await isAdmin(user.id))) notFound();
  const copy = REVIEW_COPY[locale];
  const notice = parseReviewNotice(params.notice);
  const held = await loadEventsInReview();
  const when = (date: Date) => `${formatShortDate(date.toISOString(), locale)}, ${formatTime(date.toISOString(), locale)}`;

  return (
    <section aria-label={copy.title} className="grid gap-5">
      {notice ? <UrlToast kind={REVIEW_NOTICE_KINDS[notice]} text={copy.notices[notice]} param="notice" /> : null}

      {held.length === 0 ? (
        <p className="max-w-prose border-t border-rule pt-6 text-base text-muted">{copy.empty}</p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {held.map((event) => {
            const host = event.hostName ? copy.hostedBy(event.hostName) : copy.noHost;
            const since = event.hostSince ? copy.hostSince(formatShortDate(event.hostSince.toISOString(), locale)) : null;
            return (
              <li key={event.eventId}>
                <article aria-label={event.title} className="grid gap-4 py-5 md:px-2">
                  <div className="grid min-w-0 gap-1">
                    <Link href={eventPath(event.eventId)} className={`${LINK} justify-self-start`}>
                      {event.title}
                    </Link>
                    <p className="text-base text-muted">{[when(event.startsAt), since ? `${host}, ${since}` : host].join(" · ")}</p>
                    <p className="text-base font-medium tabular-nums">
                      {[copy.price(event.priceSantim, event.capacity), copy.paidGuests(event.paidGuests)].join(" · ")}
                    </p>
                    <p className="text-sm text-muted">{copy.held(when(event.heldAt))}</p>
                  </div>
                  <ul aria-label={copy.flagsLabel} className="flex flex-wrap gap-2">
                    {event.flags.map((flag) => (
                      <li key={flag} className={TAG}>
                        {copy.flags[flag]}
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-2">
                    <form action={clearReviewAction}>
                      <input type="hidden" name="eventId" value={event.eventId} />
                      <ActionButton type="submit" aria-label={copy.approveLabel(event.title)}>
                        {copy.approve}
                      </ActionButton>
                    </form>
                    <ActionLink href={`${ADMIN_ROUTES.home}?${new URLSearchParams({ q: event.eventId })}`} variant="quiet" aria-label={copy.removeLabel(event.title)}>
                      {copy.remove}
                    </ActionLink>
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

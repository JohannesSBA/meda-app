import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckIcon } from "@/app/(app)/_components/icons";
import { clearReviewAction } from "@/app/(app)/admin/reviews/actions";
import { ActionButton } from "@/components/ui/action-button";
import { EmptyState } from "@/components/ui/empty-state";
import { LONE_LINK } from "@/components/ui/link-styles";
import { ListRow } from "@/components/ui/list-row";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInUser } from "@/lib/auth/server";
import { formatShortDate, formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { parseReviewNotice, REVIEW_COPY } from "@/lib/review-copy";
import { loadEventsInReview } from "@/lib/review/service";
import { ADMIN_ROUTES, eventPath } from "@/lib/routes";
import { UrlToast } from "@/components/ui/toaster";
import { REVIEW_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";


/** Held events, with their red flags; opened, one can go live or be removed. Admins only (issue #86). */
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
        <EmptyState Icon={CheckIcon} title={ADMIN_COPY[locale].allDone} body={copy.empty} />
      ) : (
        <ul>
          {held.map((event) => {
            const host = event.hostName ? copy.hostedBy(event.hostName) : copy.noHost;
            const since = event.hostSince ? copy.hostSince(formatShortDate(event.hostSince.toISOString(), locale)) : null;
            return (
              <ListRow
                key={event.eventId}
                label={event.title}
                isOpen={held.length === 1}
                onlyOneOf="reviews"
                title={event.title}
                detail={event.flags.map((flag) => copy.flags[flag]).join(", ")}
                opens={
                  <>
                    <div className="grid gap-1 text-base text-muted">
                      <p className="text-ink tabular-nums">{[copy.price(event.priceSantim, event.capacity), copy.paidGuests(event.paidGuests)].join(" · ")}</p>
                      <p>{[when(event.startsAt), since ? `${host}, ${since}` : host].join(" · ")}</p>
                      <p>{copy.held(when(event.heldAt))}</p>
                    </div>
                    <Link href={eventPath(event.eventId)} className={LONE_LINK}>
                      {ADMIN_COPY[locale].seeEvent}
                    </Link>
                    <form action={clearReviewAction}>
                      <input type="hidden" name="eventId" value={event.eventId} />
                      <ActionButton type="submit" aria-label={copy.approveLabel(event.title)}>
                        {copy.approve}
                      </ActionButton>
                    </form>
                    <Link href={`${ADMIN_ROUTES.home}?${new URLSearchParams({ q: event.eventId })}`} className={LONE_LINK} aria-label={copy.removeLabel(event.title)}>
                      {copy.remove}
                    </Link>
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

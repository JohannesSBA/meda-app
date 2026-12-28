import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmPasswordForm } from "@/app/(app)/admin/_components/confirm-password-form";
import { releasePayoutAction, stopPayoutAction } from "@/app/(app)/admin/payouts/actions";
import { ActionButton } from "@/components/ui/action-button";
import { isAdmin } from "@/lib/admin/access";
import { ADMIN_PAYOUTS_COPY, parsePayoutReviewNotice } from "@/lib/admin-payouts-copy";
import { PASSWORD_NEEDED } from "@/lib/admin-password-copy";
import { hasRecentPassword, RECENT_PASSWORD_MINUTES } from "@/lib/auth/recent-password";
import { getSignedInUser } from "@/lib/auth/server";
import { formatEtb, formatShortDate } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { loadPayoutsForReview } from "@/lib/payouts/service";
import { eventPath } from "@/lib/routes";
import { UrlToast } from "@/components/ui/toaster";
import { PAYOUT_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";

const LINK =
  "tap-area rounded-sm text-lg font-semibold break-words text-ink underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** Payouts under review, each with Release and Stop. Admins only (issue #82). */
export async function PayoutsList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, user, locale] = await Promise.all([searchParams, getSignedInUser(), getLocale()]);
  // Signed out gets the same 404 as a non-admin: nothing says an admin page is here.
  if (!user || !(await isAdmin(user.id))) notFound();
  const copy = ADMIN_PAYOUTS_COPY[locale];
  const notice = parsePayoutReviewNotice(params.notice);
  const passwordNeeded = !(await hasRecentPassword(new Date()));
  const passwordAsked = params.notice === PASSWORD_NEEDED;
  const payouts = await loadPayoutsForReview();

  return (
    <section aria-label={copy.listLabel} className="grid gap-5">
      {notice ? <UrlToast kind={PAYOUT_NOTICE_KINDS[notice]} text={copy.notices[notice]} param="notice" /> : null}

      {payouts.length > 0 || passwordAsked ? <ConfirmPasswordForm needed={passwordNeeded} asked={passwordAsked} minutes={RECENT_PASSWORD_MINUTES} hasNotice={notice !== null} /> : null}

      {payouts.length === 0 ? (
        <p className="max-w-prose border-t border-rule pt-6 text-base text-muted">{copy.empty}</p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {payouts.map((payout) => {
            const title = payout.eventTitle ?? copy.deletedEvent;
            const scanned = payout.reviewReason === "few-check-ins" ? ` (${payout.checkedInSpots} / ${payout.paidSpots})` : "";
            return (
              <li key={payout.id}>
                <article aria-label={title} className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center md:px-2">
                  <div className="grid min-w-0 gap-1">
                    {payout.eventId ? (
                      <Link href={eventPath(payout.eventId)} className={LINK}>
                        {title}
                      </Link>
                    ) : (
                      <p className="text-lg font-semibold">{title}</p>
                    )}
                    <p className="text-base">{payout.reviewReason ? copy.reasons[payout.reviewReason](scanned) : null}</p>
                    <p className="text-base text-muted">
                      {[copy.amount(formatEtb(payout.amountSantim, locale), formatEtb(payout.feeSantim, locale)), copy.dueOn(formatShortDate(payout.dueAt.toISOString(), locale))].join(" · ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <form action={releasePayoutAction}>
                      <input type="hidden" name="payoutId" value={payout.id} />
                      <ActionButton type="submit" aria-label={copy.releaseLabel(title)}>
                        {copy.release}
                      </ActionButton>
                    </form>
                    <form action={stopPayoutAction}>
                      <input type="hidden" name="payoutId" value={payout.id} />
                      <ActionButton type="submit" variant="quiet" aria-label={copy.stopLabel(title)}>
                        {copy.stop}
                      </ActionButton>
                    </form>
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

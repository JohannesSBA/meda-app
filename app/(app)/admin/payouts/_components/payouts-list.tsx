import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckIcon } from "@/app/(app)/_components/icons";
import { AskFirst } from "@/app/(app)/admin/_components/ask-first";
import { ConfirmPasswordForm } from "@/app/(app)/admin/_components/confirm-password-form";
import { releasePayoutAction, stopPayoutAction } from "@/app/(app)/admin/payouts/actions";
import { ActionButton } from "@/components/ui/action-button";
import { EmptyState } from "@/components/ui/empty-state";
import { LONE_LINK } from "@/components/ui/link-styles";
import { ListRow } from "@/components/ui/list-row";
import { ADMIN_COPY } from "@/lib/admin-copy";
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
        <EmptyState Icon={CheckIcon} title={ADMIN_COPY[locale].allDone} body={copy.empty} />
      ) : (
        <ul>
          {payouts.map((payout) => {
            const title = payout.eventTitle ?? copy.deletedEvent;
            const scanned = payout.reviewReason === "few-check-ins" ? ` (${payout.checkedInSpots} / ${payout.paidSpots})` : "";
            return (
              <ListRow
                key={payout.id}
                label={title}
                isOpen={payouts.length === 1}
                onlyOneOf="payouts"
                title={title}
                detail={payout.reviewReason ? copy.reasons[payout.reviewReason](scanned) : null}
                value={formatEtb(payout.amountSantim, locale)}
                opens={
                  <>
                    <p className="text-base text-muted">
                      {[copy.amount(formatEtb(payout.amountSantim, locale), formatEtb(payout.feeSantim, locale)), copy.dueOn(formatShortDate(payout.dueAt.toISOString(), locale))].join(" · ")}
                    </p>
                    {payout.eventId ? (
                      <Link href={eventPath(payout.eventId)} className={LONE_LINK}>
                        {ADMIN_COPY[locale].seeEvent}
                      </Link>
                    ) : null}
                    <form action={releasePayoutAction}>
                      <input type="hidden" name="payoutId" value={payout.id} />
                      <ActionButton type="submit" aria-label={copy.releaseLabel(title)}>
                        {copy.release}
                      </ActionButton>
                    </form>
                    <AskFirst summary={copy.stop} label={copy.stopLabel(title)} help={copy.stopHelp}>
                      <form action={stopPayoutAction}>
                        <input type="hidden" name="payoutId" value={payout.id} />
                        <ActionButton type="submit" variant="quiet">
                          {copy.stopSubmit}
                        </ActionButton>
                      </form>
                    </AskFirst>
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

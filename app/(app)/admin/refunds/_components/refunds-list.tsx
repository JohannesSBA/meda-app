import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmPasswordForm } from "@/app/(app)/admin/_components/confirm-password-form";
import { checkRefundAction, markRefundedAction, refundWithChapaAction, retryRefundAction } from "@/app/(app)/admin/refunds/actions";
import { ActionButton } from "@/components/ui/action-button";
import { Pager } from "@/components/ui/pager";
import { isAdmin } from "@/lib/admin/access";
import { ADMIN_REFUNDS_COPY } from "@/lib/admin-refunds-copy";
import { PASSWORD_NEEDED } from "@/lib/admin-password-copy";
import { hasRecentPassword, RECENT_PASSWORD_MINUTES } from "@/lib/auth/recent-password";
import { getSignedInUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatShortDate, formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import { parsePage } from "@/lib/pagination";
import { listOpenRefunds, type OpenRefund } from "@/lib/payments/refunds";
import { parseRefundNotice } from "@/lib/payments/rules";
import { ADMIN_ROUTES } from "@/lib/routes";
import { UrlToast } from "@/components/ui/toaster";
import { REFUND_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";

type RefundsCopy = (typeof ADMIN_REFUNDS_COPY)[Locale];

const LINK =
  "justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function hrefFor(page: number): string {
  return page > 1 ? `${ADMIN_ROUTES.refunds}?page=${page}` : ADMIN_ROUTES.refunds;
}

const findOpenRefunds = withErrorReporting(
  (_db: Parameters<typeof listOpenRefunds>[0], { page }: Parameters<typeof listOpenRefunds>[1]) => ({ operation: "admin.refunds_list", details: { page } }),
  listOpenRefunds,
);

function when(date: Date, locale: Locale): string {
  const iso = date.toISOString();
  return `${formatShortDate(iso, locale)}, ${formatTime(iso, locale)} ${ADDIS_ABABA_ZONE_LABEL}`;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-base break-words">{children}</dd>
    </div>
  );
}

function Refund({ item, copy, locale }: { item: OpenRefund; copy: RefundsCopy; locale: Locale }) {
  const guest = item.guestName ?? item.payerEmail ?? copy.unknownGuest;
  const waiting = item.status === "refund_pending";
  // Sent, but Chapa's answer never arrived: retry with the same reference rather than check.
  const unconfirmed = waiting && item.chapaRefundId === null;
  const chapaStep = unconfirmed
    ? { action: retryRefundAction, label: copy.retryWithChapa }
    : waiting
      ? { action: checkRefundAction, label: copy.checkWithChapa }
      : item.chapaReference
        ? { action: refundWithChapaAction, label: copy.refundWithChapa }
        : null;
  return (
    <article aria-label={`${guest}, ${formatEtb(item.amountSantim, locale)}`} className="grid gap-4 py-5 md:grid-cols-[1fr_auto] md:items-start md:px-2">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <p className="text-2xl font-semibold tabular-nums">{formatEtb(item.amountSantim, locale)}</p>
          <p className="text-lg">{guest}</p>
        </div>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <Fact label={copy.event}>{item.eventTitle ?? copy.unknownEvent}</Fact>
          <Fact label={copy.paidOn}>
            <time dateTime={item.paidAt.toISOString()}>{when(item.paidAt, locale)}</time>
          </Fact>
          <Fact label={copy.chapaReference}>
            <span className="font-mono text-sm">{item.chapaReference ?? copy.noReference}</span>
          </Fact>
          <Fact label={copy.txRef}>
            <span className="font-mono text-sm break-all">{item.txRef}</span>
          </Fact>
        </dl>
        {waiting && item.refundRequestedAt ? (
          <p className="text-base text-muted">{(unconfirmed ? copy.unconfirmedSince : copy.waiting)(when(item.refundRequestedAt, locale))}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2 md:grid md:justify-items-end">
        {chapaStep ? (
          <form action={chapaStep.action}>
            <input type="hidden" name="paymentId" value={item.id} />
            <ActionButton type="submit">{chapaStep.label}</ActionButton>
          </form>
        ) : null}
        <form action={markRefundedAction}>
          <input type="hidden" name="paymentId" value={item.id} />
          <ActionButton type="submit" variant="quiet">
            {copy.markRefunded}
          </ActionButton>
        </form>
      </div>
    </article>
  );
}

/** The open refunds, oldest first, a page at a time, each with ways to refund it. Admins only. */
export async function RefundsList({ searchParams }: { searchParams: PageProps<"/admin/refunds">["searchParams"] }) {
  const [params, user, locale] = await Promise.all([searchParams, getSignedInUser(), getLocale()]);
  const copy = ADMIN_REFUNDS_COPY[locale];
  // Signed out gets the same 404 as a non-admin: nothing says an admin page is here.
  if (!user || !(await isAdmin(user.id))) notFound();

  const notice = parseRefundNotice(params.notice);
  const passwordNeeded = !(await hasRecentPassword(new Date()));
  const passwordAsked = params.notice === PASSWORD_NEEDED;
  const page = await findOpenRefunds(getDb(), { page: parsePage(params.page) });
  return (
    <section aria-label={copy.listLabel} className="grid gap-4">
      {notice ? <UrlToast kind={REFUND_NOTICE_KINDS[notice]} text={copy.notices[notice]} param="notice" /> : null}
      {page.items.length > 0 || passwordAsked ? <ConfirmPasswordForm needed={passwordNeeded} asked={passwordAsked} minutes={RECENT_PASSWORD_MINUTES} hasNotice={notice !== null} /> : null}
      {page.items.length === 0 ? (
        <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
          <h2 className="text-xl font-semibold">{page.page > 1 ? copy.pastEnd.title(page.page) : copy.empty.title}</h2>
          {page.page > 1 ? (
            <Link href={hrefFor(1)} className={LINK}>
              {copy.pastEnd.firstPage}
            </Link>
          ) : (
            <p className="text-base text-muted">{copy.empty.body}</p>
          )}
        </div>
      ) : (
        <>
          <p className="text-sm text-muted">{copy.markRefundedHint}</p>
          <ul className="divide-y divide-rule border-y border-rule">
            {page.items.map((item) => (
              <li key={item.id}>
                <Refund item={item} copy={copy} locale={locale} />
              </li>
            ))}
          </ul>
          <Pager page={page} hrefFor={hrefFor} locale={locale} />
        </>
      )}
    </section>
  );
}

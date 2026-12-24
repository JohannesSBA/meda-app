import Link from "next/link";
import { notFound } from "next/navigation";
import { DealStatus } from "@/app/(app)/admin/partners/_components/deal-status";
import { LINK, NOTICE } from "@/app/(app)/admin/partners/_components/styles";
import { actionClassName } from "@/components/ui/action-styles";
import { Pager } from "@/components/ui/pager";
import { isAdmin } from "@/lib/admin/access";
import { ADMIN_PARTNERS_COPY, parsePartnerNotice } from "@/lib/admin-partners-copy";
import { getSignedInUser } from "@/lib/auth/server";
import { formatEtb } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import type { Partner } from "@/lib/organizations/queries";
import { loadPartners } from "@/lib/organizations/service";
import { parsePage } from "@/lib/pagination";
import { ADMIN_ROUTES, adminPartnerPath, NEW_PARTNER_PATH } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";
import { UrlToast } from "@/components/ui/toaster";
import { PARTNER_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";

type Copy = (typeof ADMIN_PARTNERS_COPY)[Locale];

function hrefFor(page: number): string {
  return page > 1 ? `${ADMIN_ROUTES.partners}?page=${page}` : ADMIN_ROUTES.partners;
}

function ownerLine({ owner, invite }: Partner, copy: Copy, now: Date): string {
  if (owner) return copy.ownerIs(owner.name);
  if (!invite) return copy.noOwner;
  return invite.expiresAt.getTime() <= now.getTime() ? copy.inviteExpired(invite.email) : copy.invited(invite.email);
}

/** Every partner, those who owe money first. Admins only (MED-17). */
export async function PartnersList({ searchParams }: { searchParams: PageProps<"/admin/partners">["searchParams"] }) {
  const [params, user, locale] = await Promise.all([searchParams, getSignedInUser(), getLocale()]);
  // Signed out gets the same 404 as a non-admin: nothing says an admin page is here.
  if (!user || !(await isAdmin(user.id))) notFound();
  const copy = ADMIN_PARTNERS_COPY[locale];
  const now = new Date();
  const today = addisAbabaDate(now);
  const notice = parsePartnerNotice(params.notice);
  const { partners, isOpen } = await loadPartners({ page: parsePage(params.page), now });

  return (
    <section aria-label={copy.listLabel} className="grid gap-5">
      {notice ? <UrlToast kind={PARTNER_NOTICE_KINDS[notice]} text={copy.notices[notice]} param="notice" /> : null}
      {isOpen ? (
        <Link href={NEW_PARTNER_PATH} className={actionClassName("primary", "justify-self-start")}>
          {copy.add}
        </Link>
      ) : (
        <p className={NOTICE}>
          {copy.closed}{" "}
          <Link href={ADMIN_ROUTES.featureFlags} className={LINK}>
            {copy.openFlags}
          </Link>
        </p>
      )}
      {partners.items.length === 0 ? (
        <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
          <h2 className="text-xl font-semibold">{partners.page > 1 ? copy.pastEnd.title(partners.page) : copy.empty.title}</h2>
          {partners.page > 1 ? (
            <Link href={hrefFor(1)} className={LINK}>
              {copy.pastEnd.firstPage}
            </Link>
          ) : (
            <p className="text-base text-muted">{copy.empty.body}</p>
          )}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-rule border-y border-rule">
            {partners.items.map((partner) => (
              <li key={partner.id} className="relative grid gap-1 py-4 hover:bg-clay/5 sm:grid-cols-[1fr_auto] sm:gap-x-6 md:px-2">
                <Link
                  href={adminPartnerPath(partner.id)}
                  className="min-w-0 text-lg font-semibold break-words after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ink"
                >
                  {partner.name}
                </Link>
                <p className="text-base font-medium tabular-nums sm:text-right">{copy.amountPer[partner.dealPeriod](formatEtb(partner.dealAmountSantim, locale))}</p>
                <p className="min-w-0 text-base break-words text-muted">{ownerLine(partner, copy, now)}</p>
                <p className="text-base text-muted sm:text-right">
                  <DealStatus partner={partner} today={today} copy={copy} locale={locale} />
                </p>
              </li>
            ))}
          </ul>
          <Pager page={partners} hrefFor={hrefFor} locale={locale} />
        </>
      )}
    </section>
  );
}

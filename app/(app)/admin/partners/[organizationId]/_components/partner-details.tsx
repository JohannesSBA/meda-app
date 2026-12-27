import Link from "next/link";
import { notFound } from "next/navigation";
import { changePartnerAction, editPartnerAction, inviteOwnerAction } from "@/app/(app)/admin/partners/actions";
import { DealStatus } from "@/app/(app)/admin/partners/_components/deal-status";
import { PartnerForm } from "@/app/(app)/admin/partners/_components/partner-form";
import { SetupStatus } from "@/app/(app)/admin/partners/_components/setup-status";
import { LINK } from "@/app/(app)/admin/partners/_components/styles";
import { InviteOwnerForm } from "@/app/(app)/admin/partners/[organizationId]/_components/invite-owner-form";
import { ActionButton } from "@/components/ui/action-button";
import { isAdmin } from "@/lib/admin/access";
import { ADMIN_PARTNERS_COPY, parsePartnerNotice } from "@/lib/admin-partners-copy";
import { getSignedInUser } from "@/lib/auth/server";
import { formatDay, formatEtb } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import { dealValues } from "@/lib/organizations/partner-form";
import type { Partner, PartnerOwner } from "@/lib/organizations/queries";
import { nextPaidUntil } from "@/lib/organizations/rules";
import { stepStates } from "@/lib/organizations/setup-progress";
import type { Setup } from "@/lib/organizations/setup-rules";
import { SETUP_PROGRESS_COPY } from "@/lib/setup-progress-copy";
import { loadPartner } from "@/lib/organizations/service";
import { ADMIN_ROUTES } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";
import { UrlToast } from "@/components/ui/toaster";
import { PARTNER_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";

type Copy = (typeof ADMIN_PARTNERS_COPY)[Locale];
type SectionProps = { partner: Partner; copy: Copy; locale: Locale; now: Date };

const HEADING = "text-2xl font-semibold";

/** One button that changes the partner, refused if the partner changed after this page loaded. */
function ChangeButton({ partner, change, variant, children }: { partner: Partner; change: "payment" | "pause" | "resume"; variant?: "primary" | "quiet"; children: string }) {
  return (
    <form action={changePartnerAction}>
      <input type="hidden" name="organizationId" value={partner.id} />
      <input type="hidden" name="seen" value={partner.updatedAt.toISOString()} />
      <input type="hidden" name="change" value={change} />
      <ActionButton type="submit" variant={variant}>
        {children}
      </ActionButton>
    </form>
  );
}

function DealSection({ partner, copy, locale, now }: SectionProps) {
  const today = addisAbabaDate(now);
  const fee = formatEtb(partner.dealAmountSantim, locale);
  return (
    <section aria-labelledby="deal-title" className="grid gap-4">
      <h2 id="deal-title" className={HEADING}>
        {copy.deal.title}
      </h2>
      <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <div className="grid gap-0.5">
          <dt className="text-sm text-muted">{copy.deal.fee}</dt>
          <dd className="text-xl font-semibold tabular-nums">{copy.amountPer[partner.dealPeriod](fee)}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-sm text-muted">{copy.deal.status}</dt>
          <dd className="text-xl">
            <DealStatus partner={partner} today={today} copy={copy} locale={locale} />
          </dd>
        </div>
        {partner.notes ? (
          <div className="grid gap-0.5 sm:col-span-2">
            <dt className="text-sm text-muted">{copy.deal.notes}</dt>
            <dd className="max-w-prose text-base break-words whitespace-pre-line">{partner.notes}</dd>
          </div>
        ) : null}
      </dl>
      <div className="grid gap-2">
        <ChangeButton partner={partner} change="payment">
          {copy.deal.markPaid(formatDay(nextPaidUntil(partner.paidUntil, partner.dealPeriod, today), locale))}
        </ChangeButton>
        <p className="text-sm text-muted">{copy.deal.markPaidHint(fee)}</p>
      </div>
    </section>
  );
}

function OwnerSection({ partner, copy, locale, now }: SectionProps) {
  const { owner, invite } = partner;
  const words = copy.owner;
  return (
    <section aria-labelledby="owner-title" className="grid gap-4 border-t border-rule pt-8">
      <h2 id="owner-title" className={HEADING}>
        {words.title}
      </h2>
      {owner ? (
        <div className="grid gap-0.5">
          <p className="text-lg font-semibold break-words">{owner.name ?? owner.userId}</p>
          <p className="text-base break-words text-muted">
            {[owner.email, words.joined(formatDay(addisAbabaDate(owner.joinedAt), locale))].filter(Boolean).join(" · ")}
          </p>
        </div>
      ) : (
        <>
          <p className="text-base break-words">
            {invite
              ? invite.expiresAt.getTime() <= now.getTime()
                ? words.expired(invite.email)
                : words.waiting(invite.email, formatDay(addisAbabaDate(invite.expiresAt), locale))
              : words.none}
          </p>
          <InviteOwnerForm key={invite?.expiresAt.toISOString()} action={inviteOwnerAction.bind(null, partner.id, partner.updatedAt.toISOString())} invitedEmail={invite?.email} />
        </>
      )}
    </section>
  );
}

/** What the owner did, skipped and has left to set up (MED-86): enough to call about, and nothing about guests or money. */
function SetupSection({ setup, owner, locale }: { setup: Setup; owner: PartnerOwner | null; locale: Locale }) {
  const copy = SETUP_PROGRESS_COPY[locale];
  return (
    <section aria-labelledby="setup-title" className="grid gap-4 border-t border-rule pt-8">
      <h2 id="setup-title" className={HEADING}>
        {copy.title}
      </h2>
      {owner ? (
        <>
          <p className="text-lg">
            <SetupStatus setup={setup} joinedAt={owner.joinedAt} locale={locale} />
          </p>
          <ul aria-label={copy.stepsLabel} className="max-w-md divide-y divide-rule border-y border-rule">
            {stepStates(setup).map(({ step, state }) => (
              <li key={step} className="flex justify-between gap-4 py-2.5 text-base">
                <span>{copy.steps[step]}</span>
                <span className={state === "done" ? "font-semibold text-pitch" : "text-muted"}>{copy.states[state]}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-base text-muted">{copy.waiting}</p>
      )}
    </section>
  );
}

/** Everything admins do with one partner. Admins only (MED-17). */
export async function PartnerDetails({ params, searchParams }: PageProps<"/admin/partners/[organizationId]">) {
  const [{ organizationId }, { notice: rawNotice }, user, locale] = await Promise.all([params, searchParams, getSignedInUser(), getLocale()]);
  // Signed out gets the same 404 as a non-admin: nothing says an admin page is here.
  if (!user || !(await isAdmin(user.id))) notFound();
  const partner = await loadPartner(organizationId);
  if (!partner) notFound();
  const copy = ADMIN_PARTNERS_COPY[locale];
  const now = new Date();
  const notice = parsePartnerNotice(rawNotice);
  const seen = partner.updatedAt.toISOString();

  return (
    <>
      <div className="grid gap-3">
        <Link href={ADMIN_ROUTES.partners} className={LINK}>
          {copy.back}
        </Link>
        <h1 className="font-title text-4xl break-words md:text-5xl">{partner.name}</h1>
        {notice ? <UrlToast kind={PARTNER_NOTICE_KINDS[notice]} text={copy.notices[notice]} param="notice" /> : null}
      </div>
      <DealSection partner={partner} copy={copy} locale={locale} now={now} />
      <OwnerSection partner={partner} copy={copy} locale={locale} now={now} />
      <SetupSection setup={partner.setup} owner={partner.owner} locale={locale} />
      <section aria-labelledby="edit-title" className="grid gap-4 border-t border-rule pt-8">
        <h2 id="edit-title" className={HEADING}>
          {copy.edit.title}
        </h2>
        {/* Keyed by the version, so a saved form starts over from what was saved. */}
        <PartnerForm key={seen} action={editPartnerAction.bind(null, partner.id, seen)} initial={dealValues(partner)} />
      </section>
      <section aria-labelledby="pause-title" className="grid gap-4 border-t border-rule pt-8">
        <h2 id="pause-title" className={HEADING}>
          {copy.pause.title}
        </h2>
        <p className="max-w-prose text-base text-muted">
          {partner.pausedAt ? copy.pause.pausedSince(formatDay(addisAbabaDate(partner.pausedAt), locale)) : copy.pause.help}
        </p>
        <ChangeButton partner={partner} change={partner.pausedAt ? "resume" : "pause"} variant="quiet">
          {partner.pausedAt ? copy.pause.resume : copy.pause.submit}
        </ChangeButton>
      </section>
    </>
  );
}

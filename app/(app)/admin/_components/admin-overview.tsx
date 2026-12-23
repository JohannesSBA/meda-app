import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ConfirmPasswordForm } from "@/app/(app)/admin/_components/confirm-password-form";
import { banAccountAction, changeHostSellingAction, deleteAccountAction, deleteEventAction, unbanAccountAction, viewAsAction } from "@/app/(app)/admin/actions";
import type { HostSellingChange } from "@/lib/hosts/service";
import { ActionButton } from "@/components/ui/action-button";
import { FEATURE_FLAGS_COPY } from "@/lib/feature-flags-copy";
import { ADMIN_COPY, ADMIN_DONE_NOTICES, parseAdminNotice } from "@/lib/admin-copy";
import type { AdminAccount, AdminEvent, AdminLogEntry } from "@/lib/admin/queries";
import { ADMIN_REASON_MAX } from "@/lib/admin/rules";
import { isAdmin } from "@/lib/admin/access";
import { loadAdminOverview } from "@/lib/admin/service";
import { PASSWORD_NEEDED } from "@/lib/admin-password-copy";
import { hasRecentPassword, RECENT_PASSWORD_MINUTES } from "@/lib/auth/recent-password";
import { getSignedInUser } from "@/lib/auth/server";
import { hasStarted } from "@/lib/events/rules";
import { formatShortDate, formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import { ADMIN_ROUTES, eventPath } from "@/lib/routes";

type Copy = (typeof ADMIN_COPY)[Locale];

const LINK =
  "rounded-sm font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const FIELD =
  "min-h-12 rounded-lg border border-rule bg-paper px-4 text-base font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const TAG = "inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold";
const SUMMARY =
  "inline-flex min-h-11 cursor-pointer list-none items-center rounded-md px-3 text-base font-semibold text-clay hover:bg-clay/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden";

function when(date: Date, locale: Locale): string {
  const iso = date.toISOString();
  return `${formatShortDate(iso, locale)}, ${formatTime(iso, locale)}`;
}

/** A form tucked behind a button, so a destructive action takes two deliberate steps. */
function ActionPanel({ summary, label, help, children }: { summary: string; label: string; help: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary aria-label={label} className={SUMMARY}>
        {summary}
      </summary>
      <div className="mt-2 grid max-w-xl gap-3 rounded-lg border border-rule bg-paper p-4">
        <p className="text-base text-muted">{help}</p>
        {children}
      </div>
    </details>
  );
}

function ReasonField({ copy }: { copy: Copy }) {
  return (
    <label className="grid gap-1 text-base font-medium">
      {copy.reason}
      <textarea name="reason" required maxLength={ADMIN_REASON_MAX} rows={2} className={`${FIELD} py-3`} />
      <span className="text-sm font-normal text-muted">{copy.reasonHint}</span>
    </label>
  );
}

function ConfirmField({ copy, name }: { copy: Copy; name: string }) {
  return (
    <label className="grid gap-1 text-base font-medium">
      {copy.confirm(name)}
      <input name="confirm" required autoComplete="off" spellCheck={false} className={FIELD} />
    </label>
  );
}

/** One button that changes a host's selling (issue #83). */
function SellingForm({ account, query, change, label, children }: { account: AdminAccount; query: string; change: HostSellingChange; label: string; children: string }) {
  return (
    <form action={changeHostSellingAction}>
      <input type="hidden" name="userId" value={account.userId} />
      <input type="hidden" name="q" value={query} />
      <input type="hidden" name="change" value={change} />
      {/* Approval is for the account the admin is looking at; a replaced one isn't approved. */}
      {change === "approve-split" && account.payoutAccount ? <input type="hidden" name="subaccountId" value={account.payoutAccount.subaccountId} /> : null}
      <ActionButton type="submit" variant="quiet" aria-label={label}>
        {children}
      </ActionButton>
    </form>
  );
}

function AccountRow({ account, adminId, query, copy, locale, now }: { account: AdminAccount; adminId: string; query: string; copy: Copy; locale: Locale; now: Date }) {
  const c = copy.accounts;
  const holdUntil = account.payoutAccount?.holdUntil ?? null;
  const onHold = holdUntil !== null && now < holdUntil;
  const protectedAccount = account.userId === adminId || account.isAdmin;
  return (
    <li>
      <article aria-label={account.name} className="grid gap-3 py-4 md:px-2">
        <div className="grid min-w-0 gap-1">
          <p className="flex flex-wrap items-center gap-2 text-lg font-semibold break-words">
            {account.name}
            {account.userId === adminId ? <span className={`${TAG} bg-ink/8`}>{c.youTag}</span> : null}
            {account.isAdmin ? <span className={`${TAG} bg-ink/8`}>{c.adminTag}</span> : null}
            {account.ban ? <span className={`${TAG} bg-clay/15 text-clay`}>{c.bannedTag}</span> : null}
          </p>
          <p className="text-base text-muted break-all">{account.email}</p>
          <p className="font-mono text-sm text-muted break-all">{account.userId}</p>
          {account.ban ? <p className="text-base">{c.bannedOn(formatShortDate(account.ban.bannedAt.toISOString(), locale), account.ban.reason)}</p> : null}
          <p className="text-base text-muted break-words">
            {account.payoutAccount
              ? `${c.payoutAccount(account.payoutAccount.accountName, account.payoutAccount.bankName)} · ${account.payoutAccount.splitApproved ? c.paidAtCheckout : c.paidAfterEvents}`
              : c.noPayoutAccount}
            {" · "}
            {onHold ? `${c.newBankAccount(when(holdUntil, locale))} · ` : null}
            {account.capsLifted || account.payoutAccount?.splitApproved ? c.capsOff : c.capsOn}
          </p>
        </div>
        {protectedAccount ? (
          <p className="text-sm text-muted">{c.adminNote}</p>
        ) : (
          <div className="flex flex-wrap items-start gap-2">
            {/* A banned account counts as signed out, so there's nothing to view as them. */}
            {account.ban ? null : (
              <form action={viewAsAction}>
                <input type="hidden" name="userId" value={account.userId} />
                <input type="hidden" name="q" value={query} />
                <ActionButton type="submit" variant="quiet" aria-label={c.viewAsLabel(account.name)}>
                  {c.viewAs}
                </ActionButton>
              </form>
            )}
            {account.ban ? (
              <form action={unbanAccountAction}>
                <input type="hidden" name="userId" value={account.userId} />
                <input type="hidden" name="q" value={query} />
                <ActionButton type="submit" variant="quiet" aria-label={c.unbanLabel(account.name)}>
                  {c.unban}
                </ActionButton>
              </form>
            ) : (
              <ActionPanel summary={c.ban} label={c.banLabel(account.name)} help={c.banHelp}>
                <form action={banAccountAction} className="grid gap-3">
                  <input type="hidden" name="userId" value={account.userId} />
                  <input type="hidden" name="q" value={query} />
                  <ReasonField copy={copy} />
                  <ActionButton type="submit" className="justify-self-start">
                    {c.banSubmit}
                  </ActionButton>
                </form>
              </ActionPanel>
            )}
            {account.payoutAccount?.splitApproved ? (
              <SellingForm account={account} query={query} change="revoke-split" label={c.revokeSplitLabel(account.name)}>
                {c.revokeSplit}
              </SellingForm>
            ) : account.payoutAccount && !account.ban && !onHold ? (
              <SellingForm account={account} query={query} change="approve-split" label={c.approveSplitLabel(account.name)}>
                {c.approveSplit}
              </SellingForm>
            ) : null}
            {account.capsLifted ? (
              <SellingForm account={account} query={query} change="restore-caps" label={c.restoreCapsLabel(account.name)}>
                {c.restoreCaps}
              </SellingForm>
            ) : account.ban ? null : (
              <SellingForm account={account} query={query} change="lift-caps" label={c.liftCapsLabel(account.name)}>
                {c.liftCaps}
              </SellingForm>
            )}
            <ActionPanel summary={c.delete} label={c.deleteLabel(account.name)} help={c.deleteHelp}>
              <form action={deleteAccountAction} className="grid gap-3">
                <input type="hidden" name="userId" value={account.userId} />
                <input type="hidden" name="q" value={query} />
                <ReasonField copy={copy} />
                <ConfirmField copy={copy} name={account.name} />
                <ActionButton type="submit" className="justify-self-start">
                  {c.deleteSubmit}
                </ActionButton>
              </form>
            </ActionPanel>
          </div>
        )}
      </article>
    </li>
  );
}

function EventRow({ event, query, copy, locale, now }: { event: AdminEvent; query: string; copy: Copy; locale: Locale; now: Date }) {
  const c = copy.events;
  const started = hasStarted(event, now);
  const status = event.cancelledAt ? c.cancelled : started ? c.started : null;
  return (
    <li>
      <article aria-label={event.title} className="grid gap-3 py-4 md:px-2">
        <div className="grid min-w-0 gap-1">
          <p className="flex flex-wrap items-center gap-2 text-lg font-semibold break-words">
            <Link href={eventPath(event.id)} className={LINK}>
              {event.title}
            </Link>
            {status ? <span className={`${TAG} bg-ink/8`}>{status}</span> : null}
            {event.hostBanned ? <span className={`${TAG} bg-clay/15 text-clay`}>{c.hostBanned}</span> : null}
          </p>
          <p className="text-base text-muted">
            {[when(event.startsAt, locale), event.hostName ? c.hostedBy(event.hostName) : event.hostId ? null : c.noHost].filter(Boolean).join(" · ")}
          </p>
          <p className="font-mono text-sm text-muted break-all">{event.id}</p>
        </div>
        {event.cancelledAt || started ? null : (
          <ActionPanel summary={c.delete} label={c.deleteLabel(event.title)} help={c.deleteHelp}>
            <form action={deleteEventAction} className="grid gap-3">
              <input type="hidden" name="eventId" value={event.id} />
              <input type="hidden" name="q" value={query} />
              <ReasonField copy={copy} />
              <ConfirmField copy={copy} name={event.title} />
              <ActionButton type="submit" className="justify-self-start">
                {c.deleteSubmit}
              </ActionButton>
            </form>
          </ActionPanel>
        )}
      </article>
    </li>
  );
}

function LogRow({ entry, copy, locale }: { entry: AdminLogEntry; copy: Copy; locale: Locale }) {
  const c = copy.log;
  const target = entry.targetLabel ?? (entry.targetKind === "account" ? c.deletedAccount : entry.targetId);
  return (
    <li className="grid gap-0.5 py-3 md:px-2">
      <p className="text-base">
        <span className="font-semibold">{c.actions[entry.action]}</span> {target}
      </p>
      <p className="text-sm text-muted">
        {[when(entry.createdAt, locale), c.by(entry.adminName ?? entry.adminId)].join(" · ")}
      </p>
      {entry.reason ? <p className="text-sm text-muted break-words">{entry.reason}</p> : null}
    </li>
  );
}

/** The admin page's body (issue #80): search, results with their actions, and the audit log. Admins only. */
export async function AdminOverview({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, user, locale] = await Promise.all([searchParams, getSignedInUser(), getLocale()]);
  // Signed out gets the same 404 as a non-admin: nothing says an admin page is here.
  if (!user || !(await isAdmin(user.id))) notFound();
  const copy = ADMIN_COPY[locale];
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const notice = parseAdminNotice(params.notice);
  const passwordNeeded = !(await hasRecentPassword(new Date()));
  const passwordAsked = params.notice === PASSWORD_NEEDED;
  const now = new Date();
  const { accounts, events, log } = await loadAdminOverview({ query });

  return (
    <div className="grid gap-10">
      <Link href={ADMIN_ROUTES.featureFlags} className={LINK}>{FEATURE_FLAGS_COPY[locale].title}</Link>
      <form role="search" action={ADMIN_ROUTES.home} className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-0 flex-1 basis-64 gap-1 text-base font-medium">
          {copy.search}
          <input type="search" name="q" defaultValue={query} maxLength={100} aria-describedby="admin-search-hint" className={FIELD} />
          <span id="admin-search-hint" className="text-sm font-normal text-muted">
            {copy.searchHint}
          </span>
        </label>
        <ActionButton type="submit" variant="quiet" className="mb-6">
          {copy.searchSubmit}
        </ActionButton>
      </form>

      {notice ? (
        <p
          role={ADMIN_DONE_NOTICES.has(notice) ? "status" : "alert"}
          className={`rounded-md border px-4 py-3 text-base ${ADMIN_DONE_NOTICES.has(notice) ? "border-rule bg-paper" : "border-clay/40 bg-clay/8 text-clay"}`}
        >
          {copy.notices[notice]}
        </p>
      ) : null}

      {accounts.length > 0 || passwordAsked ? <ConfirmPasswordForm needed={passwordNeeded} asked={passwordAsked} minutes={RECENT_PASSWORD_MINUTES} hasNotice={notice !== null} /> : null}

      {query ? (
        <>
          <section aria-labelledby="admin-accounts" className="grid gap-3">
            <h2 id="admin-accounts" className="text-2xl font-semibold">
              {copy.accounts.heading}
            </h2>
            {accounts.length === 0 ? (
              <p className="max-w-prose text-base text-muted">{copy.accounts.empty(query)}</p>
            ) : (
              <ul className="divide-y divide-rule border-y border-rule">
                {accounts.map((account) => (
                  <AccountRow key={account.userId} account={account} adminId={user.id} query={query} copy={copy} locale={locale} now={now} />
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="admin-events" className="grid gap-3">
            <h2 id="admin-events" className="text-2xl font-semibold">
              {copy.events.heading}
            </h2>
            {events.length === 0 ? (
              <p className="max-w-prose text-base text-muted">{copy.events.empty(query)}</p>
            ) : (
              <ul className="divide-y divide-rule border-y border-rule">
                {events.map((event) => (
                  <EventRow key={event.id} event={event} query={query} copy={copy} locale={locale} now={now} />
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <p className="max-w-prose text-base text-muted">{copy.start}</p>
      )}

      <section aria-labelledby="admin-log" className="grid gap-3">
        <h2 id="admin-log" className="text-2xl font-semibold">
          {copy.log.heading}
        </h2>
        {log.length === 0 ? (
          <p className="text-base text-muted">{copy.log.empty}</p>
        ) : (
          <ul className="divide-y divide-rule border-y border-rule">
            {log.map((entry) => (
              <LogRow key={entry.id} entry={entry} copy={copy} locale={locale} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

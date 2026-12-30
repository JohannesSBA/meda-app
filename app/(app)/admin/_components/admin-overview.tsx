import { notFound } from "next/navigation";
import { AccountRow } from "@/app/(app)/admin/_components/account-row";
import { AdminLog } from "@/app/(app)/admin/_components/admin-log";
import { AdminMenu } from "@/app/(app)/admin/_components/admin-menu";
import { AdminSearch } from "@/app/(app)/admin/_components/admin-search";
import { ConfirmPasswordForm } from "@/app/(app)/admin/_components/confirm-password-form";
import { EventRow } from "@/app/(app)/admin/_components/event-row";
import { SectionHeading } from "@/components/ui/section-heading";
import { UrlToast } from "@/components/ui/toaster";
import { ADMIN_COPY, ADMIN_DONE_NOTICES, parseAdminNotice } from "@/lib/admin-copy";
import { PASSWORD_NEEDED } from "@/lib/admin-password-copy";
import { isAdmin } from "@/lib/admin/access";
import { loadAdminOverview } from "@/lib/admin/service";
import { loadWaiting } from "@/lib/admin/waiting";
import { hasRecentPassword, RECENT_PASSWORD_MINUTES } from "@/lib/auth/recent-password";
import { getSignedInUser } from "@/lib/auth/server";
import { getLocale } from "@/lib/i18n/server";
import { ADMIN_ROUTES } from "@/lib/routes";

/** The admin page's body (issue #80): what waits for an answer, search with its results, and the audit log. Admins only. */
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
  const [{ accounts, events, log }, waiting] = await Promise.all([loadAdminOverview({ query }), loadWaiting()]);
  const isOnly = accounts.length + events.length === 1;

  return (
    <div className="grid gap-8">
      {notice ? <UrlToast kind={ADMIN_DONE_NOTICES.has(notice) ? "success" : "error"} text={copy.notices[notice]} param="notice" /> : null}
      <AdminSearch action={ADMIN_ROUTES.home} label={copy.search} hint={copy.searchHint} submit={copy.searchSubmit} query={query} />

      {accounts.length > 0 || passwordAsked ? <ConfirmPasswordForm needed={passwordNeeded} asked={passwordAsked} minutes={RECENT_PASSWORD_MINUTES} hasNotice={notice !== null} /> : null}

      {query ? (
        <>
          <section aria-labelledby="admin-accounts" className="grid gap-1">
            <SectionHeading id="admin-accounts" title={copy.accounts.heading} more={{ href: ADMIN_ROUTES.home, text: copy.clear }} />
            {accounts.length === 0 ? (
              <p className="max-w-prose text-base text-muted">{copy.accounts.empty(query)}</p>
            ) : (
              <ul>
                {accounts.map((account) => (
                  <AccountRow key={account.userId} account={account} adminId={user.id} query={query} isOpen={isOnly} locale={locale} now={now} />
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="admin-events" className="grid gap-1">
            <SectionHeading id="admin-events" title={copy.events.heading} />
            {events.length === 0 ? (
              <p className="max-w-prose text-base text-muted">{copy.events.empty(query)}</p>
            ) : (
              <ul>
                {events.map((event) => (
                  <EventRow key={event.id} event={event} query={query} isOpen={isOnly} locale={locale} now={now} />
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <AdminMenu waiting={waiting} locale={locale} />
      )}

      <AdminLog log={log} locale={locale} />
    </div>
  );
}

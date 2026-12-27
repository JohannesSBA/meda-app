import { notFound } from "next/navigation";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInUser } from "@/lib/auth/server";
import { formatShortDate, formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { SECURITY_LOG_COPY } from "@/lib/security-log/copy";
import { loadSecurityReport } from "@/lib/security-log/service";

/** Counts only, never whose they are. Admins only. */
export async function SecurityReportView() {
  const [user, locale] = await Promise.all([getSignedInUser(), getLocale()]);
  // Signed out gets the same 404 as a non-admin: nothing says an admin page is here.
  if (!user || !(await isAdmin(user.id))) notFound();
  const copy = SECURITY_LOG_COPY[locale];
  const { refusals, events } = await loadSecurityReport();
  const hourText = (hour: Date) => `${formatShortDate(hour.toISOString(), locale)}, ${formatTime(hour.toISOString(), locale)}`;

  return (
    <div className="grid gap-10">
      <section aria-labelledby="refusals-title" className="grid gap-4">
        <h2 id="refusals-title" className="text-2xl font-semibold">
          {copy.refusals.title}
        </h2>
        {refusals.length === 0 ? (
          <p className="border-t border-rule pt-4 text-base text-muted">{copy.refusals.empty}</p>
        ) : (
          <ul className="divide-y divide-rule border-y border-rule">
            {refusals.map(({ limit, times, accounts, busiest }) => (
              <li key={limit} className="grid gap-1 py-4 md:grid-cols-[1fr_auto] md:gap-x-6">
                <p className="text-lg font-semibold break-words">{copy.limits[limit]}</p>
                <p className="text-lg tabular-nums md:text-right">{copy.refusals.times(times)}</p>
                <p className="text-base text-muted">{copy.refusals.busiest(busiest.times, hourText(busiest.hour))}</p>
                <p className="text-base text-muted tabular-nums md:text-right">{copy.refusals.accounts(accounts)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="changes-title" className="grid gap-4">
        <h2 id="changes-title" className="text-2xl font-semibold">
          {copy.changes.title}
        </h2>
        {events.length === 0 ? (
          <p className="border-t border-rule pt-4 text-base text-muted">{copy.changes.empty}</p>
        ) : (
          <ul className="divide-y divide-rule border-y border-rule">
            {events.map(({ kind, times }) => (
              <li key={kind} className="flex items-baseline justify-between gap-6 py-3">
                <span className="text-base">{copy.events[kind]}</span>
                <span className="text-lg tabular-nums">{times.toLocaleString("en")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

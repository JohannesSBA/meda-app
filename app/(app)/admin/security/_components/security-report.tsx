import { notFound } from "next/navigation";
import { ListRow } from "@/components/ui/list-row";
import { SectionHeading } from "@/components/ui/section-heading";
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
    <div className="grid gap-8">
      <section aria-labelledby="refusals-title" className="grid gap-1">
        <SectionHeading id="refusals-title" title={copy.refusals.title} />
        {refusals.length === 0 ? (
          <p className="text-base text-muted">{copy.refusals.empty}</p>
        ) : (
          <ul>
            {refusals.map(({ limit, times, accounts, busiest }) => (
              <ListRow
                key={limit}
                title={copy.limits[limit]}
                detail={[copy.refusals.busiest(busiest.times, hourText(busiest.hour)), copy.refusals.accounts(accounts)].join(" · ")}
                value={copy.refusals.times(times)}
              />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="changes-title" className="grid gap-1">
        <SectionHeading id="changes-title" title={copy.changes.title} />
        {events.length === 0 ? (
          <p className="text-base text-muted">{copy.changes.empty}</p>
        ) : (
          <ul className="divide-y divide-rule">
            {events.map(({ kind, times }) => (
              <li key={kind} className="flex items-baseline justify-between gap-6 py-2.5 text-base">
                <span>{copy.events[kind]}</span>
                <span className="font-semibold tabular-nums">{times.toLocaleString("en")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

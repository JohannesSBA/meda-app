import { MenuSection } from "@/components/ui/menu-section";
import { ADMIN_COPY } from "@/lib/admin-copy";
import type { AdminLogEntry } from "@/lib/admin/queries";
import { adminMoment } from "@/lib/admin/when";
import type { Locale } from "@/lib/i18n/locales";

/** Everything admins did lately, with the last one on the closed line. */
export function AdminLog({ log, locale }: { log: AdminLogEntry[]; locale: Locale }) {
  const c = ADMIN_COPY[locale].log;
  const target = (entry: AdminLogEntry) => entry.targetLabel ?? (entry.targetKind === "account" ? c.deletedAccount : entry.targetId);
  const [last] = log;
  return (
    <MenuSection id="admin-log" title={c.heading} state={last ? `${c.actions[last.action]} ${target(last)}` : c.empty}>
      {last ? (
        <ul className="divide-y divide-rule">
          {log.map((entry) => (
            <li key={entry.id} className="grid gap-0.5 py-3">
              <p className="text-base break-words">
                <span className="font-semibold">{c.actions[entry.action]}</span> {target(entry)}
              </p>
              <p className="text-sm text-muted">{[adminMoment(entry.createdAt, locale), c.by(entry.adminName ?? entry.adminId)].join(" · ")}</p>
              {entry.reason ? <p className="text-sm break-words text-muted">{entry.reason}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-base text-muted">{c.empty}</p>
      )}
    </MenuSection>
  );
}

import { ListRow } from "@/components/ui/list-row";
import { SectionHeading } from "@/components/ui/section-heading";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { WAITING_KINDS, type Waiting } from "@/lib/admin/waiting";
import { FEATURE_FLAGS_COPY } from "@/lib/feature-flags-copy";
import type { Locale } from "@/lib/i18n/locales";
import { ADMIN_ROUTES } from "@/lib/routes";

/** What waits for an admin's answer, then the pages to look after. */
export function AdminMenu({ waiting, locale }: { waiting: Waiting; locale: Locale }) {
  const copy = ADMIN_COPY[locale];
  // What needs an answer comes first; the rest keeps its order, so each page stays easy to find.
  const rows = [...WAITING_KINDS.filter((kind) => waiting[kind] > 0), ...WAITING_KINDS.filter((kind) => waiting[kind] === 0)];
  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-12">
      <section aria-labelledby="admin-waiting" className="grid content-start gap-1">
        <SectionHeading id="admin-waiting" title={copy.waiting.heading} />
        <ul>
          {rows.map((kind) => (
            <ListRow
              key={kind}
              title={copy.sections[kind]}
              href={ADMIN_ROUTES[kind]}
              value={waiting[kind] > 0 ? waiting[kind].toLocaleString("en") : <span className="font-normal text-muted">{copy.waiting.none}</span>}
            />
          ))}
        </ul>
      </section>
      <section aria-labelledby="admin-pages" className="grid content-start gap-1">
        <SectionHeading id="admin-pages" title={copy.sections.label} />
        <ul>
          <ListRow title={copy.sections.partners} href={ADMIN_ROUTES.partners} />
          <ListRow title={copy.sections.groups} href={ADMIN_ROUTES.groups} />
          <ListRow title={copy.sections.security} href={ADMIN_ROUTES.security} />
          <ListRow title={FEATURE_FLAGS_COPY[locale].title} href={ADMIN_ROUTES.featureFlags} />
        </ul>
      </section>
    </div>
  );
}

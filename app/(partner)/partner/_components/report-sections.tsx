import { ViewLinks } from "@/components/ui/view-links";
import type { Locale } from "@/lib/i18n/locales";
import { PARTNER_REPORTS_COPY } from "@/lib/partner-reports-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

const SECTIONS = { overview: PARTNER_ROUTES.reports, money: PARTNER_ROUTES.money } as const;

/** Switches between the report and the partner's own money records (MED-63). */
export function ReportSections({ current, locale }: { current: keyof typeof SECTIONS; locale: Locale }) {
  const copy = PARTNER_REPORTS_COPY[locale].sections;
  return <ViewLinks label={copy.label} links={(["overview", "money"] as const).map((section) => ({ href: SECTIONS[section], text: copy[section], isCurrent: section === current }))} />;
}

import Link from "next/link";
import type { Locale } from "@/lib/i18n/locales";
import { PARTNER_REPORTS_COPY } from "@/lib/partner-reports-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

const SECTIONS = { overview: PARTNER_ROUTES.reports, money: PARTNER_ROUTES.money } as const;

/** Switches between the report and the partner's own money records (MED-63). */
export function ReportSections({ current, locale }: { current: keyof typeof SECTIONS; locale: Locale }) {
  const copy = PARTNER_REPORTS_COPY[locale].sections;
  return (
    <nav aria-label={copy.label} className="flex flex-wrap gap-1 justify-self-start rounded-lg bg-ink/6 p-1">
      {(["overview", "money"] as const).map((section) => (
        <Link
          key={section}
          href={SECTIONS[section]}
          aria-current={section === current ? "page" : undefined}
          className={`flex min-h-11 items-center rounded-md px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${section === current ? "bg-paper shadow-sm shadow-ink/10" : "text-muted hover:text-ink"}`}
        >
          {copy[section]}
        </Link>
      ))}
    </nav>
  );
}

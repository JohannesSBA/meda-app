import type { Metadata } from "next";
import { ReportSections } from "@/app/(partner)/partner/_components/report-sections";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { Report } from "@/app/(partner)/partner/reports/_components/report";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_REPORTS_COPY } from "@/lib/partner-reports-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: PARTNER_WORKSPACE_COPY[locale].metaTitle(PARTNER_REPORTS_COPY[locale].title), robots: { index: false } };
}

/** How a partner's venue is doing over some days (MED-63). */
export default async function ReportsPage({ searchParams }: PageProps<"/partner/reports">) {
  const locale = await getLocale();
  const copy = PARTNER_REPORTS_COPY[locale];
  return (
    <Screen above={<ReportSections current="overview" locale={locale} />} title={copy.title} intro={copy.intro} loading={PARTNER_WORKSPACE_COPY[locale].loading}>
      <Report searchParams={searchParams} />
    </Screen>
  );
}

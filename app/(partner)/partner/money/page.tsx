import type { Metadata } from "next";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { ReportSections } from "@/app/(partner)/partner/_components/report-sections";
import { MoneyMonth } from "@/app/(partner)/partner/money/_components/money-month";
import { getLocale } from "@/lib/i18n/server";
import { MONEY_COPY } from "@/lib/money-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: PARTNER_WORKSPACE_COPY[locale].metaTitle(MONEY_COPY[locale].title), robots: { index: false } };
}

/** What a partner earned and spent, a month at a time (MED-62). */
export default async function MoneyPage({ searchParams }: PageProps<"/partner/money">) {
  const locale = await getLocale();
  const copy = MONEY_COPY[locale];
  return (
    <Screen title={copy.title} intro={copy.intro} loading={PARTNER_WORKSPACE_COPY[locale].loading}>
      <ReportSections current="money" locale={locale} />
      <MoneyMonth searchParams={searchParams} />
    </Screen>
  );
}

import type { Metadata } from "next";
import { Calendar } from "@/app/(partner)/partner/_components/calendar";
import { AskSecondStep } from "@/app/(partner)/partner/_components/ask-second-step";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.calendar.title), robots: { index: false } };
}

/** The workspace's first page: this month's events. */
export default async function PartnerCalendarPage({ searchParams }: PageProps<"/partner">) {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <Screen title={copy.calendar.title} loading={copy.loading}>
      <AskSecondStep />
      <Calendar searchParams={searchParams} />
    </Screen>
  );
}

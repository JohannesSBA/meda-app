import type { Metadata } from "next";
import { EventsList } from "@/app/(partner)/partner/events/_components/events-list";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.events.title), robots: { index: false } };
}

/** The partner's events, a page at a time. */
export default async function PartnerEventsPage({ searchParams }: PageProps<"/partner/events">) {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <Screen title={copy.events.title} loading={copy.loading}>
      <EventsList searchParams={searchParams} />
    </Screen>
  );
}

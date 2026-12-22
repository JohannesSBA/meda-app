import type { Metadata } from "next";
import { GuestsList } from "@/app/(partner)/partner/guests/_components/guests-list";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.guests.title), robots: { index: false } };
}

/** The partner's guests. */
export default async function PartnerGuestsPage({ searchParams }: PageProps<"/partner/guests">) {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <Screen title={copy.guests.title} intro={copy.guests.intro} loading={copy.loading}>
      <GuestsList searchParams={searchParams} />
    </Screen>
  );
}

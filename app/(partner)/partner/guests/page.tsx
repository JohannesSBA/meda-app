import type { Metadata } from "next";
import { GuestsList } from "@/app/(partner)/partner/guests/_components/guests-list";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_GUESTS_COPY } from "@/lib/partner-guests-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: PARTNER_WORKSPACE_COPY[locale].metaTitle(PARTNER_GUESTS_COPY[locale].title), robots: { index: false } };
}

/** The partner's guests. */
export default async function PartnerGuestsPage({ searchParams }: PageProps<"/partner/guests">) {
  const locale = await getLocale();
  const copy = PARTNER_GUESTS_COPY[locale];
  return (
    <Screen title={copy.title} intro={copy.intro} loading={PARTNER_WORKSPACE_COPY[locale].loading}>
      <GuestsList searchParams={searchParams} />
    </Screen>
  );
}

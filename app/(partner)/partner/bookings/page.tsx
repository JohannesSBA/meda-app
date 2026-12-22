import type { Metadata } from "next";
import { BookingsList } from "@/app/(partner)/partner/bookings/_components/bookings-list";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.bookings.title), robots: { index: false } };
}

/** Bookings for all the partner's events. */
export default async function PartnerBookingsPage({ searchParams }: PageProps<"/partner/bookings">) {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <Screen title={copy.bookings.title} loading={copy.loading}>
      <BookingsList searchParams={searchParams} />
    </Screen>
  );
}

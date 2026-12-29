import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingRows } from "@/app/(partner)/partner/_components/screen";
import { GuestScreen } from "@/app/(partner)/partner/guests/[guestId]/_components/guest-screen";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_GUESTS_COPY } from "@/lib/partner-guests-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

/** Without the guest's name, so it stays out of the browser's history. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: PARTNER_GUESTS_COPY[await getLocale()].guest.metaTitle, robots: { index: false } };
}

/** One of the partner's guests: every event they booked and what they paid. */
export default async function PartnerGuestPage({ params, searchParams }: PageProps<"/partner/guests/[guestId]">) {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <main className="grid w-full max-w-3xl flex-1 content-start gap-6 px-4 md:gap-8 py-8 md:px-0 md:py-12">
      <Suspense fallback={<LoadingRows label={copy.loading} />}>
        <GuestScreen params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

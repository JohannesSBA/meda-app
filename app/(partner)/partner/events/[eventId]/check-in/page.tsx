import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckInScreen } from "@/app/(app)/events/[eventId]/check-in/_components/check-in-screen";
import { LoadingRows } from "@/app/(partner)/partner/_components/screen";
import { getLocale } from "@/lib/i18n/server";
import { requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { partnerCheckInPath, partnerEventPath } from "@/lib/routes";
import { CHECK_IN_COPY } from "@/lib/ticket-copy";

export async function generateMetadata(): Promise<Metadata> {
  return { title: CHECK_IN_COPY[await getLocale()].title, robots: { index: false } };
}

async function PartnerCheckIn({ params }: { params: PageProps<"/partner/events/[eventId]/check-in">["params"] }) {
  await requireWorkspace("takeBookings");
  return <CheckInScreen params={params} backPath={partnerEventPath} pathFor={partnerCheckInPath} />;
}

/** Checking guests in at a partner's event. Works while the partner is paused, for guests who already booked. */
export default async function PartnerCheckInPage({ params }: PageProps<"/partner/events/[eventId]/check-in">) {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <main className="grid w-full max-w-2xl flex-1 content-start gap-6 px-4 py-8 md:px-0 md:py-12">
      <Suspense fallback={<LoadingRows label={copy.loading} />}>
        <PartnerCheckIn params={params} />
      </Suspense>
    </main>
  );
}

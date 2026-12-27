import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ManageScreen } from "@/app/(app)/events/[eventId]/manage/_components/manage-screen";
import { EventNote } from "@/app/(partner)/partner/events/[eventId]/_components/event-note";
import { RentalScreen } from "@/app/(partner)/partner/events/[eventId]/_components/rental-screen";
import { LoadingRows } from "@/app/(partner)/partner/_components/screen";
import { actionClassName } from "@/components/ui/action-styles";
import { getLocale } from "@/lib/i18n/server";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { may } from "@/lib/organizations/rules";
import { loadRental, requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_EVENTS_COPY } from "@/lib/partner-events-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { copyEventPath, PARTNER_ROUTES, partnerCheckInPath, partnerSettingPath } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: MANAGE_COPY[await getLocale()].metaTitle, robots: { index: false } };
}

const PATHS = { back: () => PARTNER_ROUTES.events, checkIn: partnerCheckInPath, payouts: partnerSettingPath("payouts") };

async function PartnerEvent({ params }: { params: PageProps<"/partner/events/[eventId]">["params"] }) {
  const [{ eventId }, workspace, locale] = await Promise.all([params, requireWorkspace("takeBookings"), getLocale()]);
  const rental = await loadRental({ organizationId: workspace.organizationId, eventId });
  if (rental) return <RentalScreen {...rental} workspace={workspace} locale={locale} />;
  const canAdd = workspace.pausedAt === null;
  return (
    <ManageScreen
      params={params}
      paths={PATHS}
      backLabel={PARTNER_WORKSPACE_COPY[locale].event.back}
      showsMoney={may(workspace, "seeReports")}
      byHand={{ canAdd }}
      extraAction={
        canAdd && may(workspace, "runEvents") ? (
          <Link href={copyEventPath(eventId)} className={actionClassName("quiet")}>
            {PARTNER_EVENTS_COPY[locale].duplicate}
          </Link>
        ) : null
      }
      notes={<EventNote eventId={eventId} organizationId={workspace.organizationId} locale={locale} />}
    />
  );
}

/** One of the partner's events: who's coming, and everything to change it. A pitch booked by one guest shows its own screen. */
export default async function PartnerEventPage({ params }: PageProps<"/partner/events/[eventId]">) {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <main className="grid w-full max-w-3xl flex-1 content-start gap-10 px-4 py-8 md:px-0 md:py-12">
      <Suspense fallback={<LoadingRows label={copy.loading} />}>
        <PartnerEvent params={params} />
      </Suspense>
    </main>
  );
}

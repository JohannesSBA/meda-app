import type { Metadata } from "next";
import { Suspense } from "react";
import { ManageScreen } from "@/app/(app)/events/[eventId]/manage/_components/manage-screen";
import { LoadingRows } from "@/app/(partner)/partner/_components/screen";
import { getLocale } from "@/lib/i18n/server";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES, partnerCheckInPath } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: MANAGE_COPY[await getLocale()].metaTitle, robots: { index: false } };
}

const PATHS = { back: () => PARTNER_ROUTES.events, checkIn: partnerCheckInPath, settings: PARTNER_ROUTES.settings };

async function PartnerEvent({ params }: { params: PageProps<"/partner/events/[eventId]">["params"] }) {
  const [workspace, locale] = await Promise.all([requireWorkspace(), getLocale()]);
  return <ManageScreen params={params} paths={PATHS} backLabel={PARTNER_WORKSPACE_COPY[locale].event.back} showsMoney={workspace.role === "owner"} byHand={{ canAdd: workspace.pausedAt === null }} />;
}

/** One of the partner's events: who's coming, and everything to change it. */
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

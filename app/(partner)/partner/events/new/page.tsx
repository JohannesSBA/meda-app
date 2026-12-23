import type { Metadata } from "next";
import { NewEventForm } from "@/app/(app)/events/new/_components/new-event-form";
import { addPartnerEventAction } from "@/app/(partner)/partner/events/new/actions";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { featureEnabled } from "@/lib/feature-flags/service";
import { getLocale } from "@/lib/i18n/server";
import { mapTiles } from "@/lib/maps/tiles";
import { requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { addisAbabaDate } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.newEvent.title), robots: { index: false } };
}

/** While the partner is paused there is no form: nobody should fill it in only to be refused. */
async function AddEvent() {
  const [workspace, locale, canRepeat] = await Promise.all([requireWorkspace(), getLocale(), featureEnabled("recurring_events")]);
  if (workspace.pausedAt) return <p className="text-lg">{PARTNER_WORKSPACE_COPY[locale].newEvent.refusals.paused}</p>;
  return (
    <div className="max-w-3xl">
      <NewEventForm action={addPartnerEventAction} tiles={mapTiles()} minDate={addisAbabaDate(new Date())} submitLabels={PARTNER_WORKSPACE_COPY[locale].newEvent.submit} visibility="private" canRepeat={canRepeat} />
    </div>
  );
}

/** Adds an event to the partner's calendar. */
export default async function PartnerNewEventPage() {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <Screen title={copy.newEvent.title} intro={copy.newEvent.intro} loading={copy.loading}>
      <AddEvent />
    </Screen>
  );
}

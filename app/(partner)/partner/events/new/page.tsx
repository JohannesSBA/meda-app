import type { Metadata } from "next";
import { NewEventForm } from "@/app/(app)/events/new/_components/new-event-form";
import { addPartnerEventAction } from "@/app/(partner)/partner/events/new/actions";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { copiedFormValues } from "@/lib/events/manage-rules";
import { featureEnabled } from "@/lib/feature-flags/service";
import { getLocale } from "@/lib/i18n/server";
import { mapTiles } from "@/lib/maps/tiles";
import { loadEventToCopy, loadSpacesInUse, requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_EVENTS_COPY } from "@/lib/partner-events-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { isPublicSideOpen } from "@/lib/public-side";
import { addisAbabaDate } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.newEvent.title), robots: { index: false } };
}

/** While the partner is paused there is no form: nobody should fill it in only to be refused. */
async function AddEvent({ searchParams }: Pick<PageProps<"/partner/events/new">, "searchParams">) {
  const [{ copy }, workspace, locale, canRepeat, canSellOnline, isPublicOpen] = await Promise.all([searchParams, requireWorkspace("runEvents"), getLocale(), featureEnabled("recurring_events"), featureEnabled("chapa_payments"), isPublicSideOpen()]);
  if (workspace.pausedAt) return <p className="text-lg">{PARTNER_WORKSPACE_COPY[locale].newEvent.refusals.paused}</p>;
  const spaces = await loadSpacesInUse(workspace.organizationId);
  const original = typeof copy === "string" ? await loadEventToCopy({ organizationId: workspace.organizationId, eventId: copy }) : null;
  const copied = original && copiedFormValues(original);
  return (
    <div className="grid max-w-3xl gap-6">
      {original ? <p className="max-w-prose text-base">{PARTNER_EVENTS_COPY[locale].copiedFrom(original.title)}</p> : null}
      <NewEventForm isDocked action={addPartnerEventAction} tiles={mapTiles()} minDate={addisAbabaDate(new Date())} submitLabels={PARTNER_WORKSPACE_COPY[locale].newEvent.submit} visibility={original?.visibility ?? "private"} canChooseVisibility={isPublicOpen} canRepeat={canRepeat} spaces={spaces}
        // Without online payments a copy can't be sold that way, so it starts from paying directly.
        initial={copied ? { ...copied, payment: canSellOnline ? copied.payment : "direct" } : undefined}
      />
    </div>
  );
}

/** Adds an event to the partner's calendar, from scratch or from a copy of one (MED-57). */
export default async function PartnerNewEventPage({ searchParams }: PageProps<"/partner/events/new">) {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <Screen title={copy.newEvent.title} intro={copy.newEvent.intro} loading={copy.loading}>
      <AddEvent searchParams={searchParams} />
    </Screen>
  );
}

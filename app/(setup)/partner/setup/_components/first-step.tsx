import Link from "next/link";
import { NewEventForm } from "@/app/(app)/events/new/_components/new-event-form";
import { BookPitchForm } from "@/app/(partner)/partner/bookings/_components/book-pitch-form";
import { addFirstEventAction, bookFirstPitchAction } from "@/app/(setup)/partner/setup/first-actions";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { featureEnabled } from "@/lib/feature-flags/service";
import type { Locale } from "@/lib/i18n/locales";
import { mapTiles } from "@/lib/maps/tiles";
import type { PartnerOffer } from "@/lib/organizations/setup-rules";
import { loadBookingChoices, loadNextFreeHour, loadSpacesInUse, loadVenuePlace, type Workspace } from "@/lib/organizations/workspace";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { isPublicSideOpen } from "@/lib/public-side";
import { FIRST_THINGS, partnerSetupFirstPath, partnerSetupPath, type FirstThing } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

type Venue = Pick<Workspace, "organizationId" | "organizationName">;

/** The form that books a pitch, at the next hour that's free. Without a pitch or a place nothing can be booked, so it leads back to that step. */
async function FirstBooking({ venue: { organizationId }, locale }: { venue: Venue; locale: Locale }) {
  const copy = PARTNER_SETUP_COPY[locale].first;
  const { spaces, hasPlace } = await loadBookingChoices(organizationId);
  if (spaces.length === 0 || !hasPlace) {
    const missing = spaces.length === 0 ? "pitches" : "place";
    return (
      <div className="grid justify-items-start gap-4">
        <p className="text-lg">{copy.missing[missing].body}</p>
        <Link href={partnerSetupPath(missing)} className={actionClassName("primary")}>
          {copy.missing[missing].open}
        </Link>
      </div>
    );
  }
  const now = new Date();
  const free = await loadNextFreeHour({ organizationId, now });
  return (
    <div className="grid gap-5">
      {free ? <p className="text-base text-muted">{copy.nextFree}</p> : null}
      <BookPitchForm
        action={bookFirstPitchAction}
        spaces={spaces.map(({ id, name, hourlyRateSantim }) => ({ id, name, hourlyRateSantim }))}
        start={{ spaceId: free?.spaceId ?? spaces[0].id, date: free?.day ?? addisAbabaDate(now), time: free?.time ?? "", minutes: String(free?.minutes ?? 60) }}
      />
    </div>
  );
}

/** The form for an event, at the partner's own venue. */
async function FirstEvent({ venue: { organizationId, organizationName }, locale }: { venue: Venue; locale: Locale }) {
  const [spaces, place, canRepeat, canChooseVisibility] = await Promise.all([loadSpacesInUse(organizationId), loadVenuePlace(organizationId), featureEnabled("recurring_events"), isPublicSideOpen()]);
  return (
    <NewEventForm
      action={addFirstEventAction}
      tiles={mapTiles()}
      minDate={addisAbabaDate(new Date())}
      submitLabels={PARTNER_WORKSPACE_COPY[locale].newEvent.submit}
      visibility="private"
      canChooseVisibility={canChooseVisibility}
      canRepeat={canRepeat}
      spaces={spaces}
      initial={place ? { venue: organizationName, area: place.area, latitude: String(place.latitude), longitude: String(place.longitude) } : { venue: organizationName }}
    />
  );
}

type FirstStepProps = { offers: PartnerOffer | null; /** What a partner that does both picked to start with. */ picked: FirstThing | null; venue: Venue; locale: Locale };

/** Ends setting up with something real on the calendar: a booking, an event, or whichever of the two they pick (MED-80). */
export function FirstStep({ offers, picked, venue, locale }: FirstStepProps) {
  const copy = PARTNER_SETUP_COPY[locale].first;
  const isChoice = offers === "both" || offers === null;
  const thing = isChoice ? picked : offers === "pitches" ? "booking" : "event";
  if (!thing) {
    return (
      <div className="flex flex-wrap gap-3">
        {FIRST_THINGS.map((choice) => (
          <Link key={choice} href={partnerSetupFirstPath(choice)} className={actionClassName("primary")}>
            {copy.choices[choice]}
          </Link>
        ))}
      </div>
    );
  }
  const other = thing === "booking" ? "event" : "booking";
  return (
    <div className="grid gap-6">
      {isChoice ? (
        <Link href={partnerSetupFirstPath(other)} className={`${TEXT_LINK} inline-flex min-h-11 items-center justify-self-start`}>
          {copy.instead[other]}
        </Link>
      ) : null}
      {thing === "booking" ? <FirstBooking venue={venue} locale={locale} /> : <FirstEvent venue={venue} locale={locale} />}
    </div>
  );
}

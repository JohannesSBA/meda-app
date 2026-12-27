"use client";

import { useActionState } from "react";
import { LocationPicker } from "@/app/(app)/events/new/_components/location-picker";
import { savePlaceAction } from "@/app/(partner)/partner/settings/setup-actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { NEW_EVENT_LIMITS } from "@/lib/events/new-event";
import { useLocale } from "@/lib/i18n/locale-context";
import type { MapTiles } from "@/lib/maps/tiles";
import type { KnownPlace } from "@/lib/organizations/space-setup";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";

/** Where the venue is, for the bookings the team makes by hand. */
export function PlaceForm({ place, tiles }: { place: KnownPlace | null; tiles: MapTiles }) {
  const locale = useLocale();
  const copy = SPACE_SETUP_COPY[locale].place;
  const { area } = EVENT_FORM_COPY[locale].fields;
  const [state, formAction, isPending] = useActionState(savePlaceAction, null);
  const refused = state && !("notice" in state) ? state : null;
  const values = refused?.values ?? { area: place?.area ?? "", latitude: String(place?.latitude ?? ""), longitude: String(place?.longitude ?? "") };
  const areaError = refused?.errors?.area ?? null;
  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <p className="text-base text-muted">{copy.intro}</p>
      {place && !place.isSaved ? <p className="text-base font-medium">{copy.suggested}</p> : null}
      <div className="grid gap-2">
        <label htmlFor="venue-area" className={LABEL}>
          {area.label}
        </label>
        <input id="venue-area" name="area" type="text" maxLength={NEW_EVENT_LIMITS.areaMax} defaultValue={values.area} {...fieldErrorProps("venue-area", areaError, "venue-area-hint")} className={FIELD} />
        <p id="venue-area-hint" className="text-sm text-muted">
          {area.hint}
        </p>
        <FieldError of="venue-area" message={areaError} />
      </div>
      <LocationPicker tiles={tiles} key={`${values.latitude},${values.longitude}`} defaultValue={{ latitude: values.latitude, longitude: values.longitude }} error={refused?.errors?.pin} />
      <ActionToast state={state} />
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

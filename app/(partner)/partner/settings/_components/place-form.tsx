"use client";

import { useActionState } from "react";
import { LocationPicker } from "@/app/(app)/events/new/_components/location-picker";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import { savePlaceAction, type PlaceFormState } from "@/app/(partner)/partner/settings/setup-actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { NEW_EVENT_LIMITS } from "@/lib/events/new-event";
import { useLocale } from "@/lib/i18n/locale-context";
import type { MapTiles } from "@/lib/maps/tiles";
import type { KnownPlace } from "@/lib/organizations/space-setup";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";

function statusOf(state: PlaceFormState): { notice: string } | { error: string } | null {
  if (!state) return null;
  if ("notice" in state) return state;
  return state.error ? { error: state.error } : null;
}

/** Where the venue is, for the bookings the team makes by hand. */
export function PlaceForm({ place, tiles }: { place: KnownPlace | null; tiles: MapTiles }) {
  const locale = useLocale();
  const copy = SPACE_SETUP_COPY[locale].place;
  const { area } = EVENT_FORM_COPY[locale].fields;
  const [state, formAction, isPending] = useActionState(savePlaceAction, null);
  const refused = state && !("notice" in state) ? state : null;
  const values = refused?.values ?? { area: place?.area ?? "", latitude: String(place?.latitude ?? ""), longitude: String(place?.longitude ?? "") };
  const areaError = refused?.errors?.area;
  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <p className="text-base text-muted">{copy.intro}</p>
      {place && !place.isSaved ? <p className="text-base font-medium">{copy.suggested}</p> : null}
      <div className="grid gap-2">
        <label htmlFor="venue-area" className={LABEL}>
          {area.label}
        </label>
        <input id="venue-area" name="area" type="text" maxLength={NEW_EVENT_LIMITS.areaMax} defaultValue={values.area} aria-invalid={areaError ? true : undefined} aria-describedby={areaError ? "venue-area-error" : "venue-area-hint"} className={FIELD} />
        <p id="venue-area-hint" className="text-sm text-muted">
          {area.hint}
        </p>
        {areaError ? (
          <p id="venue-area-error" className="text-sm font-medium text-clay">
            {areaError}
          </p>
        ) : null}
      </div>
      <LocationPicker tiles={tiles} key={`${values.latitude},${values.longitude}`} defaultValue={{ latitude: values.latitude, longitude: values.longitude }} error={refused?.errors?.pin} />
      <FormStatus state={statusOf(state)} />
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}

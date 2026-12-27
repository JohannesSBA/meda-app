import { NEW_EVENT_LIMITS } from "@/lib/events/new-event";
import type { Locale } from "@/lib/i18n/locales";
import { parsePlace, type PlaceErrors, type PlaceValues, type VenuePlace } from "@/lib/organizations/space-setup-rules";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";

/** What the form for where a venue is shows after a submit. A refusal keeps what was typed. */
export type PlaceFormState = { notice: string } | { error?: string; errors?: { [Field in keyof PlaceErrors]?: string }; values?: PlaceValues } | null;

/** The place a form sent, or what it shows when something is missing. Settings and the setup wizard both ask for it (MED-78). */
export function readPlace(formData: FormData, locale: Locale): { ok: true; place: VenuePlace; values: PlaceValues } | { ok: false; state: PlaceFormState } {
  const parsed = parsePlace(formData);
  if (parsed.ok) return parsed;
  const { errors } = SPACE_SETUP_COPY[locale];
  const { area, pin } = parsed.errors;
  return { ok: false, state: { errors: { area: area === "too-long" ? errors.area[area](NEW_EVENT_LIMITS.areaMax) : area && errors.area[area], pin: pin && errors.pin }, values: parsed.values } };
}

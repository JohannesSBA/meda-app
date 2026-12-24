"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { NEW_EVENT_LIMITS } from "@/lib/events/new-event";
import { formatShortDate, formatTimeRange } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import type { ClosureChange } from "@/lib/organizations/space-setup";
import { CLOSURE_LIMITS, CLOSURE_PROBLEM_FIELD, parseClosure, parsePlace, parseSpaceSetup, type ClosureValues, type PlaceErrors, type PlaceValues, type SetupErrors, type SetupValues } from "@/lib/organizations/space-setup-rules";
import type { SpaceChange } from "@/lib/organizations/spaces";
import { changePitchSetup, changeVenuePlace, closePitch, reopenPitch } from "@/lib/organizations/workspace";
import { slotName } from "@/lib/pitch-booking-copy";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";

/** What each form shows after a submit: `field` names the input an error is about. A refusal keeps what was typed, when there is something to keep. */
export type SetupFormState = { notice: string } | { error: string; field?: "rate"; errors?: SetupErrors; values?: SetupValues } | null;
export type ClosureFormState = { notice: string } | { error: string; field?: keyof ClosureValues; values?: ClosureValues } | null;
export type PlaceFormState = { notice: string } | { error?: string; errors?: { [Field in keyof PlaceErrors]?: string }; values?: PlaceValues } | null;

/** The signed-in person's id. Whether they own the partner is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

function refusal(result: Exclude<ClosureChange, { ok: true }>, locale: Locale): string {
  const { refusals, "in-use": inUse } = PARTNER_SPACES_COPY[locale].errors;
  if (result.reason === "in-use") return inUse(result.upcoming);
  if (result.reason !== "taken") return refusals[result.reason];
  const startsAt = result.by.startsAt.toISOString();
  return SPACE_SETUP_COPY[locale].errors.closure.taken(slotName(result.by, locale), `${formatShortDate(startsAt, locale)}, ${formatTimeRange(startsAt, result.by.durationMinutes, locale)}`);
}

/** Shows `notice` with the page's fresh data, or why the change was refused. */
function answer(result: ClosureChange | SpaceChange, notice: string, locale: Locale): { notice: string } | { error: string } {
  if (!result.ok) return { error: refusal(result, locale) };
  refresh();
  return { notice };
}

export const saveSetupAction = withErrorReporting(
  (...[spaceId]: [string, SetupFormState, FormData]) => ({ operation: "organizations.save_space_setup_action", details: { spaceId } }),
  async (spaceId: string, _previous: SetupFormState, formData: FormData): Promise<SetupFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    const copy = SPACE_SETUP_COPY[locale];
    const parsed = parseSpaceSetup(formData);
    if (!parsed.ok) {
      const { errors, values } = parsed;
      return Object.keys(errors.hours).length > 0 ? { error: copy.errors.summary, errors, values } : { error: copy.errors.rate, field: "rate", errors, values };
    }
    return answer(await changePitchSetup({ ownerId, spaceId, setup: parsed.setup }), copy.setup.done, locale);
  },
);

export const addClosureAction = withErrorReporting(
  (...[spaceId]: [string, ClosureFormState, FormData]) => ({ operation: "organizations.add_closure_action", details: { spaceId } }),
  async (spaceId: string, _previous: ClosureFormState, formData: FormData): Promise<ClosureFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    const { closures, errors } = SPACE_SETUP_COPY[locale];
    const parsed = parseClosure(formData, new Date());
    if (!parsed.ok) {
      const { reason, values } = parsed;
      return { error: reason === "reason-too-long" ? errors.closure[reason](CLOSURE_LIMITS.reasonMax) : errors.closure[reason], field: CLOSURE_PROBLEM_FIELD[reason], values };
    }
    const state = answer(await closePitch({ ownerId, spaceId, closure: parsed.closure }), closures.done, locale);
    return "error" in state ? { ...state, values: parsed.values } : state;
  },
);

export const removeClosureAction = withErrorReporting(
  (spaceId: string, closureId: string) => ({ operation: "organizations.remove_closure_action", details: { spaceId, closureId } }),
  async (spaceId: string, closureId: string): Promise<{ notice: string } | { error: string }> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    return answer(await reopenPitch({ ownerId, spaceId, closureId }), SPACE_SETUP_COPY[locale].closures.removed, locale);
  },
);

export const savePlaceAction = withErrorReporting(
  { operation: "organizations.save_venue_place_action" },
  async (_previous: PlaceFormState, formData: FormData): Promise<PlaceFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    const { place, errors } = SPACE_SETUP_COPY[locale];
    const parsed = parsePlace(formData);
    if (!parsed.ok) {
      const { area, pin } = parsed.errors;
      return { errors: { area: area === "too-long" ? errors.area[area](NEW_EVENT_LIMITS.areaMax) : area && errors.area[area], pin: pin && errors.pin }, values: parsed.values };
    }
    const saved = await changeVenuePlace({ ownerId, place: parsed.place });
    if (!saved.ok) return { error: PARTNER_SPACES_COPY[locale].errors.refusals["not-owner"], values: parsed.values };
    refresh();
    return { notice: place.done };
  },
);

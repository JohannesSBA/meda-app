"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { leaveIfSetupIsOff } from "@/lib/organizations/setup-service";
import { parseSpaceName, SPACE_LIMITS } from "@/lib/organizations/space-rules";
import { parseSpaceSetup, type SetupErrors } from "@/lib/organizations/space-setup-rules";
import type { SpaceChange } from "@/lib/organizations/spaces";
import { addPitchLike, savePitch } from "@/lib/organizations/workspace";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";
import { partnerSetupPath } from "@/lib/routes";

/** Adding pitches in the setup wizard (MED-77). `hours` marks the days whose times don't fit; `name` keeps what was typed. */
export type PitchFormState = { error: string; fieldErrors?: { name?: string; rate?: string }; hours?: SetupErrors["hours"] } | null;
export type LikeFormState = { notice: string } | { error: string; field?: "name"; name: string } | null;

/** The signed-in person's id. Whether they own the partner is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

function refusal(result: Exclude<SpaceChange, { ok: true }>, locale: Locale): string {
  const { refusals, "in-use": inUse } = PARTNER_SPACES_COPY[locale].errors;
  return result.reason === "in-use" ? inUse(result.upcoming) : refusals[result.reason];
}

function nameError(reason: "required" | "too-long", locale: Locale): string {
  const { errors } = PARTNER_SPACES_COPY[locale];
  return reason === "required" ? errors.required : errors["too-long"](SPACE_LIMITS.nameMax);
}

/** Saves a pitch's name, price and hours together: a new one when `spaceId` is null. */
export const savePitchAction = withErrorReporting(
  (...[spaceId]: [string | null, PitchFormState, FormData]) => ({ operation: "organizations.save_space_action", details: { spaceId } }),
  async (spaceId: string | null, _previous: PitchFormState, formData: FormData): Promise<PitchFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    await leaveIfSetupIsOff();
    const locale = await getLocale();
    const { errors: say } = SPACE_SETUP_COPY[locale];
    const name = parseSpaceName(formData.get("name"));
    const setup = parseSpaceSetup(formData);
    if (!name.ok || !setup.ok) {
      const problems = setup.ok ? null : setup.errors;
      return { error: say.summary, fieldErrors: { ...(name.ok ? {} : { name: nameError(name.reason, locale) }), ...(problems?.rate ? { rate: say.rate } : {}) }, hours: problems?.hours };
    }
    const saved = await savePitch({ ownerId, spaceId, name: name.name, setup: setup.setup });
    if (!saved.ok) {
      const error = refusal(saved, locale);
      return saved.reason === "name-used" ? { error, fieldErrors: { name: error } } : { error };
    }
    return redirect(partnerSetupPath("pitches"));
  },
);

/** Adds a pitch with the price and hours of `spaceId`: only its name is typed. */
export const addPitchLikeAction = withErrorReporting(
  (...[spaceId]: [string, LikeFormState, FormData]) => ({ operation: "organizations.add_space_like_action", details: { spaceId } }),
  async (spaceId: string, _previous: LikeFormState, formData: FormData): Promise<LikeFormState> => {
    const ownerId = await requireUserId();
    const typed = String(formData.get("name") ?? "");
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked, name: typed };
    await leaveIfSetupIsOff();
    const locale = await getLocale();
    const parsed = parseSpaceName(typed);
    if (!parsed.ok) return { error: nameError(parsed.reason, locale), field: "name", name: typed };
    const added = await addPitchLike({ ownerId, spaceId, name: parsed.name });
    if (!added.ok) return { error: refusal(added, locale), ...(added.reason === "name-used" ? { field: "name" as const } : {}), name: typed };
    refresh();
    return { notice: PARTNER_SETUP_COPY[locale].pitches.like.done(parsed.name) };
  },
);

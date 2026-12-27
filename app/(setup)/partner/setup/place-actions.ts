"use server";

import { redirect } from "next/navigation";
import { goOn } from "@/app/(setup)/partner/setup/go-on";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import { readPlace, type PlaceFormState } from "@/lib/organizations/place-form";
import { goOnFromStep, leaveIfSetupIsOff } from "@/lib/organizations/setup-service";
import { changeVenuePlace } from "@/lib/organizations/workspace";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";

/** Saves where the venue is and goes on with the setup wizard (MED-78). */
export const savePlaceStepAction = withErrorReporting(
  { operation: "organizations.save_place_step_action" },
  async (_previous: PlaceFormState, formData: FormData): Promise<PlaceFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    await leaveIfSetupIsOff();
    const locale = await getLocale();
    const parsed = readPlace(formData, locale);
    if (!parsed.ok) return parsed.state;
    const saved = await changeVenuePlace({ ownerId: user.id, place: parsed.place });
    if (!saved.ok) return { error: PARTNER_SPACES_COPY[locale].errors.refusals["not-owner"], values: parsed.values };
    return goOn(await goOnFromStep({ ownerId: user.id, step: "place", now: new Date() }));
  },
);

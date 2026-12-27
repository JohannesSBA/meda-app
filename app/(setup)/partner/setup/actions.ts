"use server";

import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import type { SetupChange } from "@/lib/organizations/setup";
import { isPartnerOffer, isSetupStep, type SetupStep } from "@/lib/organizations/setup-rules";
import { answerOffers, finishSetupLater, goOnFromStep } from "@/lib/organizations/setup-service";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { PARTNER_ROUTES, partnerSetupPath, setupDonePath } from "@/lib/routes";

/** What a step shows when it can't go on. `field` marks an error about the question itself; everything else is a toast. */
export type SetupFormState = { error: string; field?: "offers" } | null;

/** The signed-in person's id. Whether they own a partner is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

/** The next step. When put off, or when the wizard isn't theirs or was turned off meanwhile, the calendar. */
function goOn(result: SetupChange): never {
  redirect(result.ok && result.next ? partnerSetupPath(result.next) : PARTNER_ROUTES.calendar);
}

export const saveOffersAction = withErrorReporting(
  { operation: "organizations.save_offers_action" },
  async (_previous: SetupFormState, formData: FormData): Promise<SetupFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const offers = formData.get("offers");
    if (!isPartnerOffer(offers)) return { error: PARTNER_SETUP_COPY[await getLocale()].welcome.required, field: "offers" };
    return goOn(await answerOffers({ ownerId, offers }));
  },
);

/** Continues from a step that is done, or skips one that isn't. */
export const leaveSetupStepAction = withErrorReporting(
  { operation: "organizations.leave_setup_step_action" },
  async (step: SetupStep): Promise<SetupFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    // Bound arguments come back from the browser.
    if (!isSetupStep(step)) redirect(PARTNER_ROUTES.setup);
    const result = await goOnFromStep({ ownerId, step, now: new Date() });
    // That was the last step.
    if (result.ok && !result.next) redirect(setupDonePath());
    return goOn(result);
  },
);

export const putOffSetupAction = withErrorReporting(
  { operation: "organizations.put_off_setup_action" },
  async (): Promise<SetupFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    return goOn(await finishSetupLater({ ownerId, now: new Date() }));
  },
);

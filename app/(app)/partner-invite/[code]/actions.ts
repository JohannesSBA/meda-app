"use server";

import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { signInPathFor } from "@/lib/auth/return-path";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { featureEnabled } from "@/lib/feature-flags/service";
import { getLocale } from "@/lib/i18n/server";
import { acceptPartnerInvite } from "@/lib/organizations/service";
import { PARTNER_INVITE_COPY } from "@/lib/partner-invite-copy";
import { PARTNER_ROUTES, partnerInvitePath } from "@/lib/routes";

export type AcceptInviteState = { error: string } | null;

/** Accepts the invite whose code is bound as the first argument. Then their workspace opens, for staff with what they can do there (MED-82). */
export const acceptPartnerInviteAction = withErrorReporting(
  { operation: "organizations.accept_invite_action" },
  async (code: string): Promise<AcceptInviteState> => {
    const user = await getSignedInUser();
    if (!user) redirect(signInPathFor(SIGN_IN_PATH, partnerInvitePath(code)));
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const result = await acceptPartnerInvite({ code, user, now: new Date() });
    if (!result.ok) return { error: PARTNER_INVITE_COPY[await getLocale()].acceptErrors[result.reason] };
    redirect(result.role !== "owner" && (await featureEnabled("partner_onboarding")) ? PARTNER_ROUTES.welcome : PARTNER_ROUTES.calendar);
  },
);

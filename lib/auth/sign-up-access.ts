import "server-only";
import { connection } from "next/server";
import { hasAnyAdmin } from "@/lib/admin/queries";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { featureEnabled } from "@/lib/feature-flags/service";
import { hasWaitingInvite } from "@/lib/organizations/queries";

/**
 * Whether anyone may create an account. While the public side is off (MED-59) only invited people
 * can, except on a database with no admin yet: Meda's owner signs up there first, and until someone
 * is an admin nobody could turn the flag on or invite a partner. Waits for a real request, so a
 * build never decides it.
 */
export const isSignUpOpen = withErrorReporting(
  { operation: "auth.sign_up_open" },
  async (): Promise<boolean> => {
    await connection();
    return (await featureEnabled("public_marketplace")) || !(await hasAnyAdmin(getDb()));
  },
);

/** Whether this address may create an account: anyone's while sign-up is open, otherwise one a partner invite is waiting for. */
export const maySignUp = withErrorReporting(
  { operation: "auth.may_sign_up" },
  async ({ email, now }: { email: string; now: Date }): Promise<boolean> => (await isSignUpOpen()) || hasWaitingInvite(getDb(), { email, now }),
);

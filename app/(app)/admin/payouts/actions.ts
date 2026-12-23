"use server";

import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/access";
import { PASSWORD_NEEDED } from "@/lib/admin-password-copy";
import type { PayoutReviewNotice } from "@/lib/admin-payouts-copy";
import { hasRecentPassword } from "@/lib/auth/recent-password";
import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { reviewHeldPayout } from "@/lib/payouts/service";
import { ADMIN_ROUTES } from "@/lib/routes";

/** The signed-in admin's id; anyone else, signed out too, gets the same 404 as a page that doesn't exist. */
async function requireAdminId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user || !(await isAdmin(user.id))) notFound();
  return user.id;
}

function showNotice(notice: PayoutReviewNotice | typeof PASSWORD_NEEDED): never {
  redirect(`${ADMIN_ROUTES.payouts}?${new URLSearchParams({ notice })}`);
}

async function review(formData: FormData, release: boolean): Promise<never> {
  const adminId = await requireAdminId();
  // Releasing pays the host and stopping owes the guests: both move money (MED-45).
  if (!(await hasRecentPassword(new Date()))) showNotice(PASSWORD_NEEDED);
  const payoutId = formData.get("payoutId");
  const result = await reviewHeldPayout({ payoutId: typeof payoutId === "string" ? payoutId : "", adminId, release, now: new Date() });
  showNotice(result.ok ? (release ? "released" : "stopped") : result.reason);
}

/** Releases a payout held for review (issue #82): the host is paid. Admins only. */
export const releasePayoutAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.payout_release", details: { payoutId: formData.get("payoutId") } }),
  (formData: FormData): Promise<void> => review(formData, true),
);

/** Stops a payout held for review: the money stays for the guests' refunds. Admins only. */
export const stopPayoutAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.payout_stop", details: { payoutId: formData.get("payoutId") } }),
  (formData: FormData): Promise<void> => review(formData, false),
);

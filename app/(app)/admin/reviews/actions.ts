"use server";

import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import type { ReviewNotice } from "@/lib/review-copy";
import { clearEventReview } from "@/lib/review/service";
import { ADMIN_ROUTES } from "@/lib/routes";

/** Lets a held event go live (issue #86). Admins only; anyone else gets a 404. */
export const clearReviewAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.clear_review_action", details: { eventId: formData.get("eventId") } }),
  async (formData: FormData): Promise<void> => {
    const user = await getSignedInUser();
    if (!user || !(await isAdmin(user.id))) notFound();
    const eventId = formData.get("eventId");
    const result = await clearEventReview({ adminId: user.id, eventId: typeof eventId === "string" ? eventId : "", now: new Date() });
    const notice: ReviewNotice = result.ok ? "cleared" : result.reason;
    redirect(`${ADMIN_ROUTES.reviews}?${new URLSearchParams({ notice })}`);
  },
);

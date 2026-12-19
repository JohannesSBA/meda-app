"use server";

import { redirect } from "next/navigation";
import { stopViewingAs } from "@/lib/admin/service";
import { getSignedInSession } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { ADMIN_ROUTES, SIGNED_IN_ROUTES } from "@/lib/routes";

/**
 * The banner's "Stop viewing" (issue #80, part 2): puts the admin's own session back and returns
 * them to the admin page. Someone who isn't being viewed just goes to their dashboard.
 */
export const stopViewingAsAction = withErrorReporting(
  { operation: "admin.stop_view_as_action" },
  async (): Promise<void> => {
    const session = await getSignedInSession();
    if (!session?.impersonatedBy) redirect(SIGNED_IN_ROUTES.dashboard);
    const result = await stopViewingAs({ adminId: session.impersonatedBy, userId: session.user.id, label: session.user.name, now: new Date() });
    // If Neon refused (already ended, say), the error was reported; the admin page shows who they are now.
    redirect(result.ok ? `${ADMIN_ROUTES.home}?notice=stopped-viewing` : ADMIN_ROUTES.home);
  },
);

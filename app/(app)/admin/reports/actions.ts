"use server";

import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import type { ReportNotice } from "@/lib/report-copy";
import { dismissEventReports } from "@/lib/reports/service";
import { ADMIN_ROUTES } from "@/lib/routes";

/** Dismisses an event's open reports and reopens its sales (issue #85). Admins only; anyone else gets a 404. */
export const dismissReportsAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.dismiss_reports_action", details: { eventId: formData.get("eventId") } }),
  async (formData: FormData): Promise<void> => {
    const user = await getSignedInUser();
    if (!user || !(await isAdmin(user.id))) notFound();
    const eventId = formData.get("eventId");
    const result = await dismissEventReports({ adminId: user.id, eventId: typeof eventId === "string" ? eventId : "", now: new Date() });
    const notice: ReportNotice = result.ok ? "dismissed" : result.reason;
    redirect(`${ADMIN_ROUTES.reports}?${new URLSearchParams({ notice })}`);
  },
);

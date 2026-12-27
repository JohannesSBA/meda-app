import "server-only";
import { redirect } from "next/navigation";
import type { SetupChange } from "@/lib/organizations/setup";
import { PARTNER_ROUTES, partnerSetupPath, setupDonePath } from "@/lib/routes";

/** Goes to the next step, or to the calendar: after the last step, when put off, and when the wizard isn't theirs or was turned off meanwhile. */
export function goOn(result: SetupChange): never {
  const next = result.ok ? result.next : null;
  if (next === "done") redirect(setupDonePath());
  redirect(next ? partnerSetupPath(next) : PARTNER_ROUTES.calendar);
}

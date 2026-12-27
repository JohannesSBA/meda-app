import { redirect } from "next/navigation";
import { openStep } from "@/lib/organizations/setup-rules";
import { requireSetup } from "@/lib/organizations/setup-service";
import { PARTNER_ROUTES, partnerSetupPath } from "@/lib/routes";

/** Goes on where the owner left off, on whichever device, or to the calendar when nothing is left. */
export default async function SetupPage() {
  const { setup } = await requireSetup();
  const step = openStep(setup);
  redirect(step ? partnerSetupPath(step) : PARTNER_ROUTES.calendar);
}

import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { loadSecondStep } from "@/lib/auth/second-step";
import { getSignedInSession } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { featureEnabled } from "@/lib/feature-flags/service";
import { findSetup, leaveStep, putOffSetup, saveOffers, setListHidden } from "@/lib/organizations/setup";
import { isSetupOpen, setupList, type PartnerOffer, type SetupItem, type SetupStep } from "@/lib/organizations/setup-rules";
import { firstScreen, staffWelcome } from "@/lib/organizations/staff-welcome";
import { requireWorkspace, type Workspace } from "@/lib/organizations/workspace";
import { PARTNER_ROUTES } from "@/lib/routes";

/** Setting up a new partner, for its screens and actions (MED-76). */

const loadSetup = cache(
  withErrorReporting(
    (organizationId: string) => ({ operation: "organizations.setup", details: { organizationId } }),
    (organizationId: string) => findSetup(getDb(), organizationId),
  ),
);

/** Whether this is an owner who still has setting up to do. Nobody sets up a paused partner. */
export async function isSettingUp({ role, pausedAt, organizationId }: Pick<Workspace, "role" | "pausedAt" | "organizationId">): Promise<boolean> {
  if (role !== "owner" || pausedAt || !(await featureEnabled("partner_onboarding"))) return false;
  return isSetupOpen(await loadSetup(organizationId));
}

/** Sends an owner who is still setting up to the wizard. An admin viewing as them stays, because they couldn't put it off. */
export async function sendOwnerToSetup(): Promise<void> {
  if (!(await isSettingUp(await requireWorkspace()))) return;
  if (!(await getSignedInSession())?.impersonatedBy) redirect(PARTNER_ROUTES.setup);
}

/** What is left to set up, for the owner's calendar and Settings (MED-81). Null for staff, for a paused partner, during the wizard and while it's off. */
export async function loadSetupList(workspace: Workspace): Promise<{ items: SetupItem[]; isHidden: boolean } | null> {
  const { role, pausedAt, organizationId, user } = workspace;
  if (role !== "owner" || pausedAt || !(await featureEnabled("partner_onboarding")) || (await isSettingUp(workspace))) return null;
  const [setup, secondStep] = await Promise.all([loadSetup(organizationId), loadSecondStep(user.id)]);
  return { items: setupList(setup, secondStep.isOn || secondStep.use !== "not-offered" ? secondStep : null), isHidden: setup.listHiddenAt !== null };
}

/** The partner and how far it is, for the wizard's screens. A 404 for staff and while the wizard is off; a paused partner's owner goes to the calendar, which says so. */
export async function requireSetup() {
  const workspace = await requireWorkspace("manageVenue");
  if (!(await featureEnabled("partner_onboarding"))) notFound();
  if (workspace.pausedAt) redirect(PARTNER_ROUTES.calendar);
  return { workspace, setup: await loadSetup(workspace.organizationId) };
}

/** Whether staff get the screen that says what they can do (MED-82). The owner has the wizard. */
export async function hasStaffWelcome({ role }: Pick<Workspace, "role">): Promise<boolean> {
  return role !== "owner" && (await featureEnabled("partner_onboarding"));
}

/** Who is welcomed to which partner, and what they can do there. A 404 for the owner and while the wizard is off. */
export async function loadStaffWelcome() {
  const workspace = await requireWorkspace();
  const { role, seesReports, pausedAt, organizationId, organizationName } = workspace;
  if (role === "owner" || !(await hasStaffWelcome(workspace))) notFound();
  const access = { role, seesReports };
  return { organizationName, role, opens: firstScreen(access), ...staffWelcome(access, await loadSetup(organizationId), pausedAt !== null) };
}

/** For a wizard action that saves through the workspace's own functions, which know nothing of the flag: to the calendar when it was turned off since the form opened. */
export async function leaveIfSetupIsOff(): Promise<void> {
  if (!(await featureEnabled("partner_onboarding"))) redirect(PARTNER_ROUTES.calendar);
}

/** `ownerId` is the signed-in person; each change checks that they own a partner. */
export const answerOffers = withErrorReporting(
  ({ ownerId }: { ownerId: string; offers: PartnerOffer; now: Date }) => ({ operation: "organizations.save_offers", userId: ownerId }),
  (request: { ownerId: string; offers: PartnerOffer; now: Date }) => saveOffers(getDb(), request),
);

export const goOnFromStep = withErrorReporting(
  ({ ownerId, step }: { ownerId: string; step: SetupStep; now: Date }) => ({ operation: "organizations.leave_setup_step", userId: ownerId, details: { step } }),
  (request: { ownerId: string; step: SetupStep; now: Date }) => leaveStep(getDb(), request),
);

export const finishSetupLater = withErrorReporting(
  ({ ownerId }: { ownerId: string; now: Date }) => ({ operation: "organizations.put_off_setup", userId: ownerId }),
  (request: { ownerId: string; now: Date }) => putOffSetup(getDb(), request),
);

export const changeListHidden = withErrorReporting(
  ({ ownerId }: { ownerId: string; isHidden: boolean; now: Date }) => ({ operation: "organizations.hide_setup_list", userId: ownerId }),
  (request: { ownerId: string; isHidden: boolean; now: Date }) => setListHidden(getDb(), request),
);

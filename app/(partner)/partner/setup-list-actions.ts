"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { changeListHidden } from "@/lib/organizations/setup-service";
import { PARTNER_ROUTES } from "@/lib/routes";

type ListState = { error: string } | null;

/** Hides the list of what's left to set up from the calendar (MED-81). */
export const hideSetupListAction = withErrorReporting({ operation: "organizations.hide_setup_list_action" }, async (): Promise<ListState> => {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  const blocked = await blockedWhileViewingAs();
  if (blocked) return { error: blocked };
  await changeListHidden({ ownerId: user.id, isHidden: true, now: new Date() });
  refresh();
  return null;
});

/** Brings the list back, and goes to it. */
export const showSetupListAction = withErrorReporting({ operation: "organizations.show_setup_list_action" }, async (): Promise<ListState> => {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  const blocked = await blockedWhileViewingAs();
  if (blocked) return { error: blocked };
  await changeListHidden({ ownerId: user.id, isHidden: false, now: new Date() });
  redirect(PARTNER_ROUTES.calendar);
});

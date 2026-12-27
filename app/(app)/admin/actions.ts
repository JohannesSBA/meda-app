"use server";

import { notFound, redirect } from "next/navigation";
import { ADMIN_COPY, type AdminNotice } from "@/lib/admin-copy";
import { PASSWORD_NEEDED } from "@/lib/admin-password-copy";
import { isAdmin, isAdminAccount } from "@/lib/admin/access";
import { banAccount, deleteAccountAsAdmin, deleteEventAsAdmin, startViewingAs, unbanAccount } from "@/lib/admin/service";
import { hasRecentPassword } from "@/lib/auth/recent-password";
import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import { changeHostSelling, parseHostSellingChange, type HostSellingChange } from "@/lib/hosts/service";
import { ADMIN_ROUTES, SIGNED_IN_ROUTES } from "@/lib/routes";

/** The signed-in admin's id; anyone else, signed out too, gets the same 404 as a page that doesn't exist. */
async function requireAdminId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user || !(await isAdmin(user.id))) notFound();
  return user.id;
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * What a ban or delete form shows when the admin left out the reason or mistyped the name: the
 * message stays beside that field (AGENTS.md §17). Anything else goes back to the search with a notice.
 */
export type AdminFieldState = { error: string; field: "reason" | "confirm" } | null;

/** A refusal about the reason or the typed name, as a field error; any other result, back to the search. */
async function fieldErrorOrNotice(formData: FormData, notice: AdminNotice): Promise<AdminFieldState> {
  if (notice === "reason" || notice === "confirm") return { error: ADMIN_COPY[await getLocale()].notices[notice], field: notice };
  showNotice(formData, notice);
}

/** Back to the search the admin was on, with what happened. */
function showNotice(formData: FormData, notice: AdminNotice | typeof PASSWORD_NEEDED): never {
  const params = new URLSearchParams({ notice });
  const query = field(formData, "q").trim().slice(0, 100);
  if (query) params.set("q", query);
  redirect(`${ADMIN_ROUTES.home}?${params}`);
}

/** Stops here, with nothing done, unless the admin typed their password recently (MED-45). */
async function requireRecentPassword(formData: FormData): Promise<void> {
  if (!(await hasRecentPassword(new Date()))) showNotice(formData, PASSWORD_NEEDED);
}

/** Bans an account (issue #80). Admins only. */
export const banAccountAction = withErrorReporting(
  (...[, formData]: [AdminFieldState, FormData]) => ({ operation: "admin.ban_action", details: { target: formData.get("userId") } }),
  async (_previous: AdminFieldState, formData: FormData): Promise<AdminFieldState> => {
    const adminId = await requireAdminId();
    const result = await banAccount({ adminId, userId: field(formData, "userId"), reason: formData.get("reason"), now: new Date() });
    return fieldErrorOrNotice(formData, result.ok ? "banned" : result.reason);
  },
);

/** Lifts a ban. Admins only. */
export const unbanAccountAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.unban_action", details: { target: formData.get("userId") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    const result = await unbanAccount({ adminId, userId: field(formData, "userId"), now: new Date() });
    showNotice(formData, result.ok ? "unbanned" : result.reason);
  },
);

/** Deletes an account after the admin typed its name. Admins only. */
export const deleteAccountAction = withErrorReporting(
  (...[, formData]: [AdminFieldState, FormData]) => ({ operation: "admin.delete_account_action", details: { target: formData.get("userId") } }),
  async (_previous: AdminFieldState, formData: FormData): Promise<AdminFieldState> => {
    const adminId = await requireAdminId();
    await requireRecentPassword(formData);
    const result = await deleteAccountAsAdmin({
      adminId,
      userId: field(formData, "userId"),
      confirm: formData.get("confirm"),
      reason: formData.get("reason"),
      now: new Date(),
    });
    return fieldErrorOrNotice(formData, result.ok ? "account-deleted" : result.reason);
  },
);

/** Deletes an event after the admin typed its title. Admins only. */
export const deleteEventAction = withErrorReporting(
  (...[, formData]: [AdminFieldState, FormData]) => ({ operation: "admin.delete_event_action", details: { eventId: formData.get("eventId") } }),
  async (_previous: AdminFieldState, formData: FormData): Promise<AdminFieldState> => {
    const adminId = await requireAdminId();
    const result = await deleteEventAsAdmin({
      adminId,
      eventId: field(formData, "eventId"),
      confirm: formData.get("confirm"),
      reason: formData.get("reason"),
      now: new Date(),
    });
    return fieldErrorOrNotice(formData, result.ok ? "event-deleted" : result.reason === "not-host" ? "no-event" : result.reason);
  },
);

/**
 * Starts viewing Meda as the person (issue #80, part 2) and opens their dashboard. The banner on
 * every screen then says so and stops it. Admins only.
 */
export const viewAsAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.view_as_action", details: { target: formData.get("userId") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    await requireRecentPassword(formData);
    const result = await startViewingAs({ adminId, userId: field(formData, "userId"), now: new Date() });
    if (!result.ok) showNotice(formData, result.reason);
    redirect(SIGNED_IN_ROUTES.dashboard);
  },
);

const SELLING_DONE: Record<HostSellingChange, AdminNotice> = {
  "lift-caps": "caps-lifted",
  "restore-caps": "caps-restored",
  "approve-split": "split-approved",
  "revoke-split": "split-revoked",
};

/** Lifts or restores a host's new-host limit, or approves or revokes paying them at checkout (issue #83). Admins only. */
export const changeHostSellingAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.host_selling_action", details: { target: formData.get("userId"), change: formData.get("change") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    const change = parseHostSellingChange(formData.get("change"));
    if (!change) showNotice(formData, "unchanged");
    // From then on the money leaves Meda at each sale, so it needs the password like a payout does.
    if (change === "approve-split") await requireRecentPassword(formData);
    if (field(formData, "userId") === adminId) showNotice(formData, "self");
    if (await isAdminAccount(field(formData, "userId"))) showNotice(formData, "admin");
    const result = await changeHostSelling({ adminId, userId: field(formData, "userId"), change, subaccountId: field(formData, "subaccountId") || null, now: new Date() });
    showNotice(formData, result.ok ? SELLING_DONE[change] : result.reason === "banned" ? "host-banned" : result.reason);
  },
);

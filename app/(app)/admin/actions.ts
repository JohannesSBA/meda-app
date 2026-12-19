"use server";

import { notFound, redirect } from "next/navigation";
import type { AdminNotice } from "@/lib/admin-copy";
import { isAdmin } from "@/lib/admin/rules";
import { banAccount, deleteAccountAsAdmin, deleteEventAsAdmin, unbanAccount } from "@/lib/admin/service";
import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { ADMIN_ROUTES } from "@/lib/routes";

/** The signed-in admin's id; anyone else, signed out too, gets the same 404 as a page that doesn't exist. */
async function requireAdminId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user || !isAdmin(user.id)) notFound();
  return user.id;
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Back to the search the admin was on, with what happened. */
function showNotice(formData: FormData, notice: AdminNotice): never {
  const params = new URLSearchParams({ notice });
  const query = field(formData, "q").trim().slice(0, 100);
  if (query) params.set("q", query);
  redirect(`${ADMIN_ROUTES.home}?${params}`);
}

/** Bans an account (issue #80). Admins only. */
export const banAccountAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.ban_action", details: { target: formData.get("userId") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    const result = await banAccount({ adminId, userId: field(formData, "userId"), reason: formData.get("reason"), now: new Date() });
    showNotice(formData, result.ok ? "banned" : result.reason);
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
  (formData: FormData) => ({ operation: "admin.delete_account_action", details: { target: formData.get("userId") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    const result = await deleteAccountAsAdmin({
      adminId,
      userId: field(formData, "userId"),
      confirm: formData.get("confirm"),
      reason: formData.get("reason"),
      now: new Date(),
    });
    showNotice(formData, result.ok ? "account-deleted" : result.reason);
  },
);

/** Deletes an event after the admin typed its title. Admins only. */
export const deleteEventAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.delete_event_action", details: { eventId: formData.get("eventId") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    const result = await deleteEventAsAdmin({
      adminId,
      eventId: field(formData, "eventId"),
      confirm: formData.get("confirm"),
      reason: formData.get("reason"),
      now: new Date(),
    });
    showNotice(formData, result.ok ? "event-deleted" : result.reason === "not-host" ? "no-event" : result.reason);
  },
);

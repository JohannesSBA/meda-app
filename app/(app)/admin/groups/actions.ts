"use server";

import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/access";
import type { GroupVerifyNotice } from "@/lib/admin-groups-copy";
import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { verifyGroup } from "@/lib/groups/service";
import { ADMIN_ROUTES } from "@/lib/routes";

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

/** Back to the list the admin was on, with what happened. */
function showNotice(formData: FormData, notice: GroupVerifyNotice): never {
  const params = new URLSearchParams({ notice });
  const query = field(formData, "q");
  const page = field(formData, "page");
  if (query) params.set("q", query);
  if (/^[1-9]\d*$/.test(page) && page !== "1") params.set("page", page);
  redirect(`${ADMIN_ROUTES.groups}?${params}`);
}

async function setVerified(formData: FormData, verified: boolean): Promise<never> {
  const adminId = await requireAdminId();
  const result = await verifyGroup({ groupId: field(formData, "groupId"), adminId, verified, reviewedName: field(formData, "name"), now: new Date() });
  showNotice(formData, result.ok ? (verified ? "verified" : "unverified") : result.reason);
}

/** Gives the group Meda's verified badge (issue #79). Admins only. */
export const verifyGroupAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.group_verify", details: { groupId: formData.get("groupId") } }),
  (formData: FormData): Promise<void> => setVerified(formData, true),
);

/** Takes the badge away. Admins only. */
export const unverifyGroupAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.group_unverify", details: { groupId: formData.get("groupId") } }),
  (formData: FormData): Promise<void> => setVerified(formData, false),
);

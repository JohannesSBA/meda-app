import "server-only";
import { hasAdminAccess, hasAdminRole } from "@/lib/admin/queries";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";

/** Whether this person may act as an admin. Read on every authorization decision. Never cache roles. */
export const isAdmin = withErrorReporting(
  (userId: string | null | undefined) => ({ operation: "admin.authorize", userId: userId ?? undefined }),
  (userId: string | null | undefined): Promise<boolean> => userId ? hasAdminAccess(getDb(), userId) : Promise.resolve(false),
);

/**
 * Whether the account belongs to an admin, even one who hasn't set up the second step yet (MED-44).
 * For protecting that account and showing the way to set up; `isAdmin` decides what someone may do.
 */
export const isAdminAccount = withErrorReporting(
  (userId: string) => ({ operation: "admin.is_account", userId }),
  (userId: string): Promise<boolean> => hasAdminRole(getDb(), userId),
);

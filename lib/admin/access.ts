import "server-only";
import { hasAdminAccess } from "@/lib/admin/queries";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";

/** Read on every authorization decision, including target-account protections. Never cache roles. */
export const isAdmin = withErrorReporting(
  (userId: string | null | undefined) => ({ operation: "admin.authorize", userId: userId ?? undefined }),
  (userId: string | null | undefined): Promise<boolean> => userId ? hasAdminAccess(getDb(), userId) : Promise.resolve(false),
);

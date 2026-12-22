import "server-only";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInSession } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { listFeatureFlags, listFlagChanges, lockAdminRole, lockFeatureFlag, saveFlagChange } from "@/lib/feature-flags/queries";
import { parseFlagChange } from "@/lib/feature-flags/rules";

const HISTORY_LIMIT = 30;

/** No impersonation session can administer flags, even when impersonating an admin. */
export async function flagAdminId(): Promise<string | null> {
  const session = await getSignedInSession();
  return session && !session.impersonatedBy && await isAdmin(session.user.id) ? session.user.id : null;
}

export const loadFlagManagement = withErrorReporting({ operation: "feature_flags.management" }, async () => {
  if (!(await flagAdminId())) return null;
  const db = getDb();
  const [flags, history] = await Promise.all([listFeatureFlags(db), listFlagChanges(db, HISTORY_LIMIT)]);
  return { flags, history };
});

export const changeFeatureFlag = withErrorReporting({ operation: "feature_flags.change" }, async (raw: unknown) => {
  const adminId = await flagAdminId();
  if (!adminId) return { ok: false, reason: "forbidden" } as const;
  const input = parseFlagChange(raw);
  if (!input) return { ok: false, reason: "invalid" } as const;
  return getDb().transaction(async (tx) => {
    if (!(await lockAdminRole(tx, adminId))) return { ok: false, reason: "forbidden" } as const;
    const flag = await lockFeatureFlag(tx, input.key);
    if (!flag) return { ok: false, reason: "invalid" } as const;
    if (flag.version !== input.version) return { ok: false, reason: "conflict" } as const;
    if (flag.enabled === input.enabled) return { ok: true } as const; // No-op: no new version or audit record.
    await saveFlagChange(tx, { flag, enabled: input.enabled, actorId: adminId, now: new Date() });
    return { ok: true } as const;
  });
});

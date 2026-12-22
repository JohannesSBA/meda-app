import "server-only";
import { desc, eq } from "drizzle-orm";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInSession } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { featureFlagChanges, featureFlags, userProfiles } from "@/lib/db/schema";
import { withErrorReporting } from "@/lib/errors";
import { listFeatureFlags } from "@/lib/feature-flags/queries";
import { parseFlagChange } from "@/lib/feature-flags/rules";

/** No impersonation session can administer flags, even when impersonating an admin. */
export async function flagAdminId(): Promise<string | null> {
  const session = await getSignedInSession();
  return session && !session.impersonatedBy && await isAdmin(session.user.id) ? session.user.id : null;
}

export const loadFlagManagement = withErrorReporting({ operation: "feature_flags.management" }, async () => {
  if (!(await flagAdminId())) return null;
  const db = getDb();
  const [flags, history] = await Promise.all([
    listFeatureFlags(db),
    db.select().from(featureFlagChanges).orderBy(desc(featureFlagChanges.createdAt), desc(featureFlagChanges.id)).limit(30),
  ]);
  return { flags, history };
});

export const changeFeatureFlag = withErrorReporting({ operation: "feature_flags.change" }, async (raw: unknown) => {
  const adminId = await flagAdminId();
  if (!adminId) return { ok: false, reason: "forbidden" } as const;
  const input = parseFlagChange(raw);
  if (!input) return { ok: false, reason: "invalid" } as const;
  return getDb().transaction(async (tx) => {
    // Hold the role row until commit, so a concurrent revocation cannot precede this write.
    const [admin] = await tx.select({ isAdmin: userProfiles.isAdmin }).from(userProfiles).where(eq(userProfiles.userId, adminId)).for("share");
    if (!admin?.isAdmin) return { ok: false, reason: "forbidden" } as const;
    const [flag] = await tx.select().from(featureFlags).where(eq(featureFlags.key, input.key)).for("update");
    if (!flag) return { ok: false, reason: "invalid" } as const;
    if (flag.version !== input.version) return { ok: false, reason: "conflict" } as const;
    if (flag.enabled === input.enabled) return { ok: true } as const; // No-op: no new version or audit record.
    const now = new Date();
    const version = flag.version + 1;
    await tx.update(featureFlags).set({ enabled: input.enabled, version, updatedAt: now }).where(eq(featureFlags.key, input.key));
    await tx.insert(featureFlagChanges).values({ key: input.key, actorId: adminId, oldEnabled: flag.enabled, newEnabled: input.enabled, version, createdAt: now });
    return { ok: true } as const;
  });
});

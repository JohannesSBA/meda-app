import { asc, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { featureFlagChanges, featureFlags, users } from "@/lib/db/schema";
import { FEATURE_KEYS, type FeatureKey } from "@/lib/feature-flags/rules";

/** Idempotent migration/seed helper. Never overwrite an operator's choice. */
export async function registerFeatureFlags(db: Database): Promise<void> {
  await db.insert(featureFlags).values(FEATURE_KEYS.map((key) => ({ key }))).onConflictDoNothing();
}

export async function listFeatureFlags(db: Database) {
  return db.select().from(featureFlags).where(inArray(featureFlags.key, [...FEATURE_KEYS])).orderBy(asc(featureFlags.key));
}

export async function readFeatureFlag(db: Database, key: string): Promise<boolean> {
  const [flag] = await db.select({ enabled: featureFlags.enabled }).from(featureFlags).where(eq(featureFlags.key, key));
  return flag?.enabled === true;
}

/** Newest first. The id breaks ties so the order is stable. */
export async function listFlagChanges(db: Database, limit: number) {
  return db.select().from(featureFlagChanges).orderBy(desc(featureFlagChanges.createdAt), desc(featureFlagChanges.id)).limit(limit);
}

/** Holds the person's role row until the transaction ends, so a revocation can't slip in before its write. */
export async function lockAdminRole(tx: Database, userId: string): Promise<boolean> {
  const [person] = await tx.select({ role: users.role, secondStep: users.twoFactorEnabled }).from(users).where(eq(users.id, userId)).for("share");
  return person?.role === "admin" && person.secondStep;
}

/** Holds the flag row until the transaction ends, so competing changes run one after the other. */
export async function lockFeatureFlag(tx: Database, key: FeatureKey) {
  const [flag] = await tx.select().from(featureFlags).where(eq(featureFlags.key, key)).for("update");
  return flag ?? null;
}

/** Writes the new state, its next version and the matching history entry. Call with the row from `lockFeatureFlag`. */
export async function saveFlagChange(
  tx: Database,
  { flag, enabled, actorId, now }: { flag: { key: string; enabled: boolean; version: number }; enabled: boolean; actorId: string; now: Date },
): Promise<void> {
  const version = flag.version + 1;
  await tx.update(featureFlags).set({ enabled, version, updatedAt: now }).where(eq(featureFlags.key, flag.key));
  await tx.insert(featureFlagChanges).values({ key: flag.key, actorId, oldEnabled: flag.enabled, newEnabled: enabled, version, createdAt: now });
}

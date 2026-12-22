import { asc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { featureFlags } from "@/lib/db/schema";
import { FEATURE_KEYS } from "@/lib/feature-flags/rules";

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

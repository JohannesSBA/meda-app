import "server-only";
import { getDb, type Database } from "@/lib/db/client";
import { reportError } from "@/lib/errors";
import { listFeatureFlags, readFeatureFlag } from "@/lib/feature-flags/queries";
import { FEATURE_REGISTRY, isFeatureKey, type ClientFlags } from "@/lib/feature-flags/rules";

/** No cross-request cache. Every decision reads committed state; errors deny gated work. */
export async function featureEnabled(key: string, db?: Database): Promise<boolean> {
  if (!isFeatureKey(key)) return false;
  try { return await readFeatureFlag(db ?? getDb(), key); }
  catch (error) {
    await reportError(error, { operation: "feature_flags.evaluate", details: { key } });
    return false;
  }
}

/** Only client-safe evaluated booleans; never expose audit, actors, or management versions. */
export async function loadClientFlags(): Promise<ClientFlags> {
  try {
    const flags: ClientFlags = {};
    for (const row of await listFeatureFlags(getDb())) {
      if (isFeatureKey(row.key) && FEATURE_REGISTRY[row.key].clientVisible) flags[row.key] = row.enabled;
    }
    return flags;
  } catch (error) {
    await reportError(error, { operation: "feature_flags.client_read" });
    return {};
  }
}

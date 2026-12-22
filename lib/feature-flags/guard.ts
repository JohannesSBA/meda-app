import "server-only";
import { featureEnabled } from "@/lib/feature-flags/service";
import type { FeatureKey } from "@/lib/feature-flags/rules";

/** Run after ordinary authorization, at execution time, before any protected side effect. */
export async function runWithFeature<T>(key: FeatureKey, operation: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; reason: "feature-disabled" }> {
  if (!(await featureEnabled(key))) return { ok: false, reason: "feature-disabled" };
  return { ok: true, value: await operation() };
}

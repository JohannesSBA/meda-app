/** Registration is code-reviewed; operators only change persisted state. Every new flag starts off. */
export const FEATURE_KEYS = ["feature_flags_demo", "chapa_payments", "partner_workspace", "recurring_events", "public_marketplace", "partner_onboarding"] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export const FEATURE_REGISTRY = {
  feature_flags_demo: { clientVisible: true },
  chapa_payments: { clientVisible: true },
  /** Only server components and actions ask about it, so browsers aren't told. */
  partner_workspace: { clientVisible: false },
  /** Only the workspace's server components and actions ask about it. */
  recurring_events: { clientVisible: false },
  /** Event browsing, public pages and open sign-up (MED-59). Asked through lib/public-side.ts. */
  public_marketplace: { clientVisible: true },
  /** The setup wizard for new partner owners (MED-76). Asked through lib/organizations/setup-service.ts. */
  partner_onboarding: { clientVisible: false },
} satisfies Record<FeatureKey, { clientVisible: boolean }>;
export type ClientFlags = Partial<Record<FeatureKey, boolean>>;

export function isFeatureKey(value: unknown): value is FeatureKey {
  return typeof value === "string" && Object.hasOwn(FEATURE_REGISTRY, value);
}

export function parseFlagChange(value: unknown): { key: FeatureKey; enabled: boolean; version: number } | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  if (!isFeatureKey(input.key) || typeof input.enabled !== "boolean" || !Number.isSafeInteger(input.version) || (input.version as number) < 0) return null;
  return { key: input.key, enabled: input.enabled, version: input.version as number };
}

/** Refuse malformed payloads rather than treating strings such as "false" as enabled. */
export function parseClientFlags(value: unknown): ClientFlags {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: ClientFlags = {};
  for (const key of FEATURE_KEYS) {
    if (FEATURE_REGISTRY[key].clientVisible && (value as Record<string, unknown>)[key] === true) result[key] = true;
  }
  return result;
}

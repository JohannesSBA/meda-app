/**
 * Red flags that send a paid event to an admin before it goes live (issue #86). Pure: no database,
 * so the checks can be tuned and tested in one place. The service gathers the facts under the
 * host's lock and holds the event when any flag trips.
 *
 * - `new-account-high-price`: the host's account is younger than `newAccountDays` and a ticket
 *   costs at least `highPriceEtb`.
 * - `many-paid-events`: this is at least the `burstEvents`-th paid event the host created within
 *   `burstHours`.
 * - `shared-payout-account`: another account's payout details match this host's (same bank, same
 *   last four digits, same account name). Meda keeps only the last four digits, so this is a strong
 *   hint, not proof.
 * - `changed-after-sales`: the date, time or place moved after guests paid.
 *
 * Hosts an admin verified for split payouts skip the first three; a move after sales is checked
 * for everyone, because it is how a bait-and-switch looks.
 *
 * Settings: MEDA_REVIEW_NEW_ACCOUNT_DAYS (7), MEDA_REVIEW_HIGH_PRICE_ETB (1000),
 * MEDA_REVIEW_BURST_EVENTS (3), MEDA_REVIEW_BURST_HOURS (24).
 */

export const REVIEW_FLAGS = ["new-account-high-price", "many-paid-events", "shared-payout-account", "changed-after-sales"] as const;
export type ReviewFlag = (typeof REVIEW_FLAGS)[number];

export type ReviewPolicy = {
  newAccountDays: number;
  highPriceEtb: number;
  burstEvents: number;
  burstHours: number;
};

export const DEFAULT_REVIEW_POLICY: ReviewPolicy = { newAccountDays: 7, highPriceEtb: 1000, burstEvents: 3, burstHours: 24 };

type Env = Record<string, string | undefined>;

function wholeNumber(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < min || Number(raw) > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}; got "${raw}"`);
  }
  return Number(raw);
}

/** The red-flag settings from the environment. A typo throws rather than switching a check off. */
export function readReviewPolicy(env: Env = process.env): ReviewPolicy {
  return {
    newAccountDays: wholeNumber(env, "MEDA_REVIEW_NEW_ACCOUNT_DAYS", DEFAULT_REVIEW_POLICY.newAccountDays, 1, 365),
    highPriceEtb: wholeNumber(env, "MEDA_REVIEW_HIGH_PRICE_ETB", DEFAULT_REVIEW_POLICY.highPriceEtb, 1, 10_000_000),
    burstEvents: wholeNumber(env, "MEDA_REVIEW_BURST_EVENTS", DEFAULT_REVIEW_POLICY.burstEvents, 2, 1000),
    burstHours: wholeNumber(env, "MEDA_REVIEW_BURST_HOURS", DEFAULT_REVIEW_POLICY.burstHours, 1, 24 * 30),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

export type ListingFacts = {
  /** When the host signed up; null when their account is gone (treated as brand new). */
  hostSince: Date | null;
  /** An admin approved the host for split payouts. */
  verified: boolean;
  /** Paid events the host created within the burst window, counting this one. */
  recentPaidEvents: number;
  /** Another account has the same payout details. */
  sharedPayoutAccount: boolean;
};

/**
 * Flags for a paid event being put on sale: when it is created, and when an edit raises its price.
 * Free events never go to review.
 */
export function listingFlags({ priceSantim, facts, now, policy }: { priceSantim: number; facts: ListingFacts; now: Date; policy: ReviewPolicy }): ReviewFlag[] {
  if (priceSantim <= 0 || facts.verified) return [];
  const flags: ReviewFlag[] = [];
  const ageMs = facts.hostSince ? now.getTime() - facts.hostSince.getTime() : 0;
  if (ageMs < policy.newAccountDays * DAY_MS && priceSantim >= policy.highPriceEtb * 100) flags.push("new-account-high-price");
  if (facts.recentPaidEvents >= policy.burstEvents) flags.push("many-paid-events");
  if (facts.sharedPayoutAccount) flags.push("shared-payout-account");
  return flags;
}

type Placed = { startsAt: Date; durationMinutes: number; venue: string; area: string; latitude: number; longitude: number };

/** Whether an edit moved the event in time or place. */
export function movedEvent(current: Placed, next: Placed): boolean {
  return (
    current.startsAt.getTime() !== next.startsAt.getTime() ||
    current.durationMinutes !== next.durationMinutes ||
    current.venue !== next.venue ||
    current.area !== next.area ||
    current.latitude !== next.latitude ||
    current.longitude !== next.longitude
  );
}

/** Flags for a host's edit. `paidGuests` counts guests whose booking is paid for. */
export function editFlags({
  current,
  next,
  paidGuests,
  listing,
}: {
  current: Placed & { priceSantim: number };
  next: Placed & { priceSantim: number };
  paidGuests: number;
  /** The listing flags, worked out only when the edit raised the price; otherwise []. */
  listing: ReviewFlag[];
}): ReviewFlag[] {
  const flags = new Set<ReviewFlag>(next.priceSantim > current.priceSantim ? listing : []);
  if (paidGuests > 0 && movedEvent(current, next)) flags.add("changed-after-sales");
  return REVIEW_FLAGS.filter((flag) => flags.has(flag));
}

/** Words for matching payout account names: case, spacing and punctuation don't count. */
export function normalizeAccountName(name: string): string {
  return name
    .normalize("NFKC")
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(" ");
}

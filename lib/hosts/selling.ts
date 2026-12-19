/**
 * Who may sell paid tickets, and how many (issue #83, owner's hybrid model). Pure: no database.
 *
 * - Free events stay open to everyone.
 * - Before a paid event: the current host terms, accepted in Settings (issue #87).
 * - Before a paid event: a payout account whose account name matches the host's name on Meda
 *   (Chapa already checks the bank's name against the account).
 * - A host Meda hasn't approved for split payouts sells under a cap: at most `ticketCap` paid spots
 *   and `salesCapEtb` of sales across their open paid events (ones not yet decided by #82). The
 *   cap is multiplied by `growth` for every past paid event that was paid out. Admins can lift it.
 *
 * Caps are settings: MEDA_NEW_HOST_TICKET_CAP, MEDA_NEW_HOST_SALES_CAP_ETB, MEDA_HOST_CAP_GROWTH.
 */

type Env = Record<string, string | undefined>;

export const DEFAULT_NEW_HOST_TICKET_CAP = 50;
export const DEFAULT_NEW_HOST_SALES_CAP_ETB = 25_000;
export const DEFAULT_HOST_CAP_GROWTH = 2;

export type HostCapPolicy = { ticketCap: number; salesCapEtb: number; growth: number };

function wholeNumber(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < min || Number(raw) > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}; got "${raw}"`);
  }
  return Number(raw);
}

/** The new-host caps from the environment. A typo throws rather than lifting every cap. */
export function readHostCapPolicy(env: Env = process.env): HostCapPolicy {
  return {
    ticketCap: wholeNumber(env, "MEDA_NEW_HOST_TICKET_CAP", DEFAULT_NEW_HOST_TICKET_CAP, 1, 100_000),
    salesCapEtb: wholeNumber(env, "MEDA_NEW_HOST_SALES_CAP_ETB", DEFAULT_NEW_HOST_SALES_CAP_ETB, 1, 100_000_000),
    growth: wholeNumber(env, "MEDA_HOST_CAP_GROWTH", DEFAULT_HOST_CAP_GROWTH, 1, 10),
  };
}

/** What a host may have on sale at once, or null when they have no cap. */
export type HostCaps = { tickets: number; salesSantim: number } | null;

/** Steps of growth stop here, so a long record can't overflow; an admin lifts the cap past it. */
const MAX_GROWTH_STEPS = 10;

export function hostCaps({ paidOutEvents, uncapped, policy }: { paidOutEvents: number; uncapped: boolean; policy: HostCapPolicy }): HostCaps {
  if (uncapped) return null;
  const factor = policy.growth ** Math.min(Math.max(paidOutEvents, 0), MAX_GROWTH_STEPS);
  return { tickets: policy.ticketCap * factor, salesSantim: policy.salesCapEtb * 100 * factor };
}

function words(name: string): string[] {
  return name
    .normalize("NFKC")
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * Whether the bank account's name is the host's: every word of the host's name appears in the
 * account name, in any order, and there are at least two (a bank adds a grandfather's name, so
 * "Abebe Kebede" matches "ABEBE KEBEDE TESFAYE", but "Abebe" alone matches nothing).
 */
export function namesMatch(hostName: string, accountName: string): boolean {
  const host = words(hostName);
  const account = new Set(words(accountName));
  return host.length >= 2 && host.every((word) => account.has(word));
}

export type SellingFacts = {
  hostName: string | null;
  /** The host accepted the current host terms (lib/hosts/terms.ts). */
  acceptedHostTerms: boolean;
  payoutAccountName: string | null;
  caps: HostCaps;
  /** Paid spots and sales (santim) on the host's other open paid events. */
  openSpots: number;
  openSalesSantim: number;
};

export type SellingRefusal = "needs-host-terms" | "needs-payout-account" | "payout-name-mismatch" | "over-ticket-cap" | "over-sales-cap";

export type SellingDecision = { ok: true } | { ok: false; reason: SellingRefusal; caps: HostCaps; openSpots: number; openSalesSantim: number };

/** Whether the host may put this event on sale with its capacity and price. Free events always may. */
export function decidePaidEvent(input: { capacity: number; priceSantim: number }, facts: SellingFacts): SellingDecision {
  if (input.priceSantim <= 0) return { ok: true };
  const refuse = (reason: SellingRefusal): SellingDecision => ({ ok: false, reason, caps: facts.caps, openSpots: facts.openSpots, openSalesSantim: facts.openSalesSantim });
  if (!facts.acceptedHostTerms) return refuse("needs-host-terms");
  if (!facts.payoutAccountName) return refuse("needs-payout-account");
  if (!facts.hostName || !namesMatch(facts.hostName, facts.payoutAccountName)) return refuse("payout-name-mismatch");
  if (!facts.caps) return { ok: true };
  if (facts.openSpots + input.capacity > facts.caps.tickets) return refuse("over-ticket-cap");
  if (facts.openSalesSantim + input.capacity * input.priceSantim > facts.caps.salesSantim) return refuse("over-sales-cap");
  return { ok: true };
}

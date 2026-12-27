/**
 * When Meda pays a host the money it held for an event (issue #82, owner's hybrid model): hosts
 * not approved for split payments are paid after the event, once it has had time to show it was
 * real. Pure: no Chapa, no database.
 *
 * - A cancelled event's money goes back to its guests (#58), never to the host.
 * - Otherwise the payout is due PAYOUT_DELAY_HOURS after the event ends.
 * - Check-ins are the proof the event happened (#31): when fewer than PAYOUT_MIN_CHECK_IN_PERCENT
 *   of its paid spots were scanned, or its host is banned, an admin looks before anything is sent.
 *
 * - After a host swaps their bank account, nothing goes to the new one for BANK_CHANGE_HOLD_HOURS
 *   (MED-45), so a host whose account was taken over has time to notice and tell Meda.
 *
 * The owner confirmed 72 hours and 30% on 2026-12-19; both can still be
 * changed with MEDA_PAYOUT_DELAY_HOURS and MEDA_PAYOUT_MIN_CHECK_IN_PERCENT.
 */

type Env = Record<string, string | undefined>;

export const DEFAULT_PAYOUT_DELAY_HOURS = 72;
export const DEFAULT_PAYOUT_MIN_CHECK_IN_PERCENT = 30;

/** How long money waits after a host replaces their bank account (MED-45). */
export const BANK_CHANGE_HOLD_HOURS = 72;

/** Where a host's held payout stands. The first two are worked out from the event; the rest are recorded. */
export const PAYOUT_STATUSES = ["review", "due", "sending", "paid", "failed", "cancelled"] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

/** Why an admin must look before a payout goes out. */
export const PAYOUT_REVIEW_REASONS = ["few-check-ins", "host-banned", "reported", "in-review"] as const;
export type PayoutReviewReason = (typeof PAYOUT_REVIEW_REASONS)[number];

function wholeNumber(env: Env, name: string, fallback: number, max: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  if (!/^\d{1,4}$/.test(raw) || Number(raw) > max) throw new Error(`${name} must be a whole number from 0 to ${max}; got "${raw}"`);
  return Number(raw);
}

export type PayoutPolicy = { delayHours: number; minCheckInPercent: number };

/** The payout wait and check-in bar from the environment. A typo throws rather than paying early. */
export function readPayoutPolicy(env: Env = process.env): PayoutPolicy {
  return {
    delayHours: wholeNumber(env, "MEDA_PAYOUT_DELAY_HOURS", DEFAULT_PAYOUT_DELAY_HOURS, 24 * 30),
    minCheckInPercent: wholeNumber(env, "MEDA_PAYOUT_MIN_CHECK_IN_PERCENT", DEFAULT_PAYOUT_MIN_CHECK_IN_PERCENT, 100),
  };
}

const HOUR_MS = 60 * 60 * 1000;

/** When the event ends. */
export function eventEndsAt(event: { startsAt: Date; durationMinutes: number }): Date {
  return new Date(event.startsAt.getTime() + event.durationMinutes * 60 * 1000);
}

/** Until when money waits because the bank account was replaced at `replacedAt`, or null when it wasn't. */
export function bankHoldUntil(replacedAt: Date | null): Date | null {
  return replacedAt ? new Date(replacedAt.getTime() + BANK_CHANGE_HOLD_HOURS * HOUR_MS) : null;
}

/** When the payout for this event falls due: after the event's own wait, and after any bank change hold. */
export function payoutDueAt(event: { startsAt: Date; durationMinutes: number }, policy: PayoutPolicy, holdUntil: Date | null): Date {
  const afterEvent = eventEndsAt(event).getTime() + policy.delayHours * HOUR_MS;
  return new Date(Math.max(afterEvent, holdUntil?.getTime() ?? 0));
}

export type PayoutFacts = {
  event: { startsAt: Date; durationMinutes: number; cancelledAt: Date | null };
  /** What Meda holds for the host after its fee, in santim. */
  owedSantim: number;
  /** Spots on paid, still-live bookings, and how many of those were checked in. */
  paidSpots: number;
  checkedInSpots: number;
  hostBanned: boolean;
  /** Guests reported the event and an admin hasn't cleared it (issue #85). */
  salesPaused: boolean;
  /** A red flag sent the event to an admin and no admin has cleared it yet (issue #86). */
  inReview: boolean;
  /**
   * Open (not dismissed) reports from guests who booked (issue #85). Any one of them sends the
   * payout to an admin: the buyer guarantee (issue #87) promises a report filed before the payout
   * is decided is looked at before the host is paid.
   */
  openBookedReports: number;
  /** Until when money waits after the host replaced their bank account; null when they didn't. */
  bankHoldUntil: Date | null;
};

export type PayoutDecision =
  | { kind: "nothing" }
  | { kind: "wait"; dueAt: Date }
  | { kind: "cancelled" }
  | { kind: "review"; reason: PayoutReviewReason; dueAt: Date }
  | { kind: "due"; dueAt: Date };

/** What to do about the money Meda holds for an event's host, now. */
export function decidePayout(facts: PayoutFacts, now: Date, policy: PayoutPolicy): PayoutDecision {
  if (facts.event.cancelledAt) return facts.owedSantim > 0 ? { kind: "cancelled" } : { kind: "nothing" };
  if (facts.owedSantim <= 0) return { kind: "nothing" };
  const dueAt = payoutDueAt(facts.event, policy, facts.bankHoldUntil);
  if (now < dueAt) return { kind: "wait", dueAt };
  if (facts.hostBanned) return { kind: "review", reason: "host-banned", dueAt };
  if (facts.salesPaused || facts.openBookedReports > 0) return { kind: "review", reason: "reported", dueAt };
  if (facts.inReview) return { kind: "review", reason: "in-review", dueAt };
  if (!hasEnoughCheckIns(facts, policy)) return { kind: "review", reason: "few-check-ins", dueAt };
  return { kind: "due", dueAt };
}

/** True when enough paid spots were scanned at the door. */
export function hasEnoughCheckIns({ paidSpots, checkedInSpots }: { paidSpots: number; checkedInSpots: number }, policy: PayoutPolicy): boolean {
  if (paidSpots <= 0) return false;
  return checkedInSpots * 100 >= paidSpots * policy.minCheckInPercent;
}

/** What the host's manage screen says about the money Meda holds for them. */
export type HostPayoutStage =
  | { kind: "held"; dueAt: Date }
  | { kind: "review" }
  | { kind: "due" }
  | { kind: "paid"; paidAt: Date }
  | { kind: "cancelled" };

/**
 * The stage of the payout for one event: from its recorded row once Meda decided, else worked out
 * from the event. Null when Meda holds nothing for the host. "sending" and "failed" read as due:
 * to the host it's still on its way. A recorded payout a bank change pushed back reads as held.
 */
export function hostPayoutStage(
  recorded: { status: PayoutStatus; paidAt: Date | null; dueAt: Date } | null,
  event: { startsAt: Date; durationMinutes: number; cancelledAt: Date | null },
  owedSantim: number,
  policy: PayoutPolicy,
  { holdUntil, now }: { holdUntil: Date | null; now: Date },
): HostPayoutStage | null {
  if (recorded) {
    switch (recorded.status) {
      case "review":
        return { kind: "review" };
      case "cancelled":
        return { kind: "cancelled" };
      case "paid":
        if (!recorded.paidAt) throw new Error("A paid payout must have paidAt");
        return { kind: "paid", paidAt: recorded.paidAt };
      case "due":
        return now < recorded.dueAt ? { kind: "held", dueAt: recorded.dueAt } : { kind: "due" };
      case "sending":
      case "failed":
        return { kind: "due" };
    }
  }
  if (owedSantim <= 0) return null;
  if (event.cancelledAt) return { kind: "cancelled" };
  return { kind: "held", dueAt: payoutDueAt(event, policy, holdUntil) };
}

import type { Database } from "@/lib/db/client";
import { cancelPayoutsForCancelledEvents, eventsAwaitingPayoutDecision, lockPayoutFacts, savePayoutDecision } from "@/lib/payouts/queries";
import { decidePayout, type PayoutPolicy } from "@/lib/payouts/release";

/** At most this many events are decided per run, so one run stays short; the next picks up the rest. */
export const PAYOUT_DECISIONS_PER_RUN = 200;

export type PayoutRunResult = { due: number; review: number; cancelled: number };

/**
 * Decides what happens to the money Meda held for each event's host (issue #82): due, under
 * review, or cancelled (it goes to refunds). One event per transaction, with the event row locked
 * first like booking and settling do. Payouts not yet sent whose event was cancelled since are
 * cancelled too. Safe to run at any time, as often as wanted: a decision is recorded once.
 * Sending the money is a separate step.
 */
export async function decideHeldPayouts(
  db: Database,
  { now, policy, limit = PAYOUT_DECISIONS_PER_RUN }: { now: Date; policy: PayoutPolicy; limit?: number },
): Promise<PayoutRunResult> {
  const result: PayoutRunResult = { due: 0, review: 0, cancelled: await cancelPayoutsForCancelledEvents(db, now) };
  const eventIds = await eventsAwaitingPayoutDecision(db, { now, delayHours: policy.delayHours, limit });
  for (const eventId of eventIds) {
    const outcome = await db.transaction(async (tx) => {
      const facts = await lockPayoutFacts(tx, eventId);
      if (!facts) return null;
      const decision = decidePayout(facts, now, policy);
      if (decision.kind === "nothing" || decision.kind === "wait") return null;
      const saved = await savePayoutDecision(tx, {
        eventId,
        hostId: facts.hostId,
        amountSantim: facts.owedSantim,
        feeSantim: facts.feeSantim,
        status: decision.kind,
        reviewReason: decision.kind === "review" ? decision.reason : null,
        // A cancelled event's money is never due to the host; the date only records when it was decided.
        dueAt: decision.kind === "cancelled" ? now : decision.dueAt,
        now,
      });
      return saved ? decision.kind : null;
    });
    if (outcome) result[outcome] += 1;
  }
  return result;
}

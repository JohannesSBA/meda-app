import type { Database } from "@/lib/db/client";
import type { EventRow } from "@/lib/db/schema";
import type { NewEventInput } from "@/lib/events/new-event";
import { onlinePriceSantim } from "@/lib/events/payment";
import { notify } from "@/lib/notifications/queries";
import { countPaidGuests, holdForReview, loadListingFacts } from "@/lib/review/queries";
import { editFlags, listingFlags, readReviewPolicy, type ReviewFlag, type ReviewPolicy } from "@/lib/review/rules";

/**
 * Red-flag review (issue #86), run inside the publish or edit transaction after the event row is
 * written. When a flag trips, the event is held and the host notified (once). Returns the flags
 * that tripped now, so the caller can alert the owner after the commit.
 */

async function hold(tx: Database, { eventId, hostId, flags, now }: { eventId: string; hostId: string; flags: ReviewFlag[]; now: Date }): Promise<ReviewFlag[]> {
  if (flags.length === 0) return [];
  const started = await holdForReview(tx, { eventId, flags, now });
  if (started) await notify(tx, { userId: hostId, kind: "event_in_review", eventId });
  return flags;
}

/** For a new event. `priceSantim` is what it sells for on Meda: events that sell nothing there are never held. */
export async function reviewNewEvent(
  tx: Database,
  { eventId, hostId, priceSantim, now, policy = readReviewPolicy() }: { eventId: string; hostId: string; priceSantim: number; now: Date; policy?: ReviewPolicy },
): Promise<ReviewFlag[]> {
  if (priceSantim <= 0) return [];
  const facts = await loadListingFacts(tx, { hostId, exceptEventId: eventId, now, policy });
  return hold(tx, { eventId, hostId, flags: listingFlags({ priceSantim, facts, now, policy }), now });
}

/** For a host's edit of `current` (the row before it) into `input`. Call under the event lock, with `input.payment` filled in. */
export async function reviewEventEdit(
  tx: Database,
  { current, input, hostId, now, policy = readReviewPolicy() }: { current: EventRow; input: NewEventInput; hostId: string; now: Date; policy?: ReviewPolicy },
): Promise<ReviewFlag[]> {
  // Money paid straight to a partner never reaches Meda, so only what is sold online is checked (MED-35).
  const priceSantim = onlinePriceSantim(input);
  const raised = priceSantim > onlinePriceSantim(current);
  const listing = raised
    ? listingFlags({ priceSantim, facts: await loadListingFacts(tx, { hostId, exceptEventId: current.id, now, policy }), now, policy })
    : [];
  const flags = editFlags({ current: { ...current, priceSantim: onlinePriceSantim(current) }, next: { ...input, priceSantim }, paidGuests: await countPaidGuests(tx, current.id), listing });
  return hold(tx, { eventId: current.id, hostId, flags, now });
}

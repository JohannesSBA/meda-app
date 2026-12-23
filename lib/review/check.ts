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

async function hold(tx: Database, { eventIds, hostId, flags, now }: { eventIds: string[]; hostId: string; flags: ReviewFlag[]; now: Date }): Promise<ReviewFlag[]> {
  if (flags.length === 0) return [];
  const started: string[] = [];
  for (const eventId of eventIds) {
    if (await holdForReview(tx, { eventId, flags, now })) started.push(eventId);
  }
  if (started.length > 0) await notify(tx, { userId: hostId, kind: "event_in_review", eventId: started[0] });
  return flags;
}

/**
 * For a new event, or every date of a new series (MED-53): they share their price and host, so one
 * check covers them all, and the host hears about it once. `priceSantim` is what it sells for on Meda:
 * events that sell nothing there are never held.
 */
export async function reviewNewEvents(
  tx: Database,
  { eventIds, hostId, priceSantim, now, policy = readReviewPolicy() }: { eventIds: string[]; hostId: string; priceSantim: number; now: Date; policy?: ReviewPolicy },
): Promise<ReviewFlag[]> {
  if (priceSantim <= 0) return [];
  const facts = await loadListingFacts(tx, { hostId, exceptEventId: eventIds[0], now, policy });
  return hold(tx, { eventIds, hostId, flags: listingFlags({ priceSantim, facts, now, policy }), now });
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
  return hold(tx, { eventIds: [current.id], hostId, flags, now });
}

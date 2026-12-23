import type { Database } from "@/lib/db/client";
import type { EventRow } from "@/lib/db/schema";
import type { NewEventInput } from "@/lib/events/new-event";
import { onlinePriceSantim } from "@/lib/events/payment";
import { notify } from "@/lib/notifications/queries";
import { countPaidGuests, holdForReview, loadListingFacts } from "@/lib/review/queries";
import { editFlags, listingFlags, readReviewPolicy, REVIEW_FLAGS, type ReviewFlag, type ReviewPolicy } from "@/lib/review/rules";

/**
 * Red-flag review (issue #86), run inside the publish or edit transaction after the event row is
 * written. When a flag trips, the event is held and the host notified (once). Returns the flags
 * that tripped now, so the caller can alert the owner after the commit.
 */

/** Holds each event with its flags, and tells the host once, whatever the number. Returns every flag that tripped. */
async function hold(tx: Database, { found, hostId, now }: { found: { eventId: string; flags: ReviewFlag[] }[]; hostId: string; now: Date }): Promise<ReviewFlag[]> {
  const started: string[] = [];
  for (const { eventId, flags } of found) {
    if (flags.length > 0 && (await holdForReview(tx, { eventId, flags, now }))) started.push(eventId);
  }
  if (started.length > 0) await notify(tx, { userId: hostId, kind: "event_in_review", eventId: started[0] });
  return REVIEW_FLAGS.filter((flag) => found.some(({ flags }) => flags.includes(flag)));
}

/**
 * For a new event, or every date of a new series (MED-53): they share their price and host, so one
 * check covers them all. `priceSantim` is what it sells for on Meda: events that sell nothing there are never held.
 */
export async function reviewNewEvents(
  tx: Database,
  { eventIds, hostId, priceSantim, now, policy = readReviewPolicy() }: { eventIds: string[]; hostId: string; priceSantim: number; now: Date; policy?: ReviewPolicy },
): Promise<ReviewFlag[]> {
  if (priceSantim <= 0) return [];
  const facts = await loadListingFacts(tx, { hostId, exceptEventIds: eventIds.slice(0, 1), now, policy });
  const flags = listingFlags({ priceSantim, facts, now, policy });
  return hold(tx, { found: eventIds.map((eventId) => ({ eventId, flags })), hostId, now });
}

/** An edit of `current` (the row before it) into `input`, with `input.payment` filled in. */
export type ReviewedEdit = { current: EventRow; input: NewEventInput };

/** For a host's edit of one event, or of several dates of a series together (MED-54). Call under the events' locks. */
export async function reviewEventEdits(
  tx: Database,
  { edits, hostId, now, policy = readReviewPolicy() }: { edits: ReviewedEdit[]; hostId: string; now: Date; policy?: ReviewPolicy },
): Promise<ReviewFlag[]> {
  const found: { eventId: string; flags: ReviewFlag[] }[] = [];
  for (const { current, input } of edits) {
    // Money paid straight to a partner never reaches Meda, so only what is sold online is checked (MED-35).
    const priceSantim = onlinePriceSantim(input);
    const raised = priceSantim > onlinePriceSantim(current);
    const listing = raised
      ? listingFlags({ priceSantim, facts: await loadListingFacts(tx, { hostId, exceptEventIds: [current.id], now, policy }), now, policy })
      : [];
    const flags = editFlags({ current: { ...current, priceSantim: onlinePriceSantim(current) }, next: { ...input, priceSantim }, paidGuests: await countPaidGuests(tx, current.id), listing });
    found.push({ eventId: current.id, flags });
  }
  return hold(tx, { found, hostId, now });
}

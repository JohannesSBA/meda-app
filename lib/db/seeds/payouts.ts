import { inArray, or } from "drizzle-orm";
import { events, hostPayouts } from "@/lib/db/schema";
import { takings } from "@/lib/db/seeds/bookings";
import { EVENTS, eventId, startOf, type EventKey } from "@/lib/db/seeds/events";
import { PEOPLE } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import type { PayoutReviewReason, PayoutStatus } from "@/lib/payouts/release";

type SeedPayout = { event: EventKey; status: PayoutStatus; reviewReason?: PayoutReviewReason; reviewed?: true };

const PAYOUTS: readonly SeedPayout[] = [
  { event: "payoutDue", status: "due" },
  { event: "payoutSending", status: "sending" },
  // Held for few check-ins at first, then released by an admin.
  { event: "payoutPaid", status: "paid", reviewReason: "few-check-ins", reviewed: true },
  { event: "payoutFailed", status: "failed" },
  { event: "payoutCancelled", status: "cancelled" },
  { event: "payoutFewCheckIns", status: "review", reviewReason: "few-check-ins" },
  { event: "payoutReported", status: "review", reviewReason: "reported" },
  { event: "payoutInReview", status: "review", reviewReason: "in-review" },
  { event: "payoutHostBanned", status: "review", reviewReason: "host-banned" },
];

/** Payouts that reached Chapa carry the reference Meda sent. */
const TRANSFERRED: readonly PayoutStatus[] = ["sending", "paid", "failed"];

export const payouts: SeedArea = {
  name: "payouts",
  async clear(db) {
    // One payout per event: the hourly job may have written one for a seeded event.
    const seededEvents = db.select({ id: events.id }).from(events).where(isSeeded(events.id));
    await db.delete(hostPayouts).where(or(isSeeded(hostPayouts.id), inArray(hostPayouts.eventId, seededEvents)));
  },
  async fill(db, now) {
    await db.insert(hostPayouts).values(
      PAYOUTS.map(({ event, status, reviewReason, reviewed }) => {
        const { totalSantim, feeSantim } = takings(event);
        const dueAt = daysFrom(startOf(event, now), 3);
        return {
          id: seedId(`payout:${event}`),
          eventId: eventId(event),
          hostId: PEOPLE[EVENTS[event].host].id,
          amountSantim: totalSantim - feeSantim,
          feeSantim,
          status,
          reviewReason: reviewReason ?? null,
          dueAt,
          ...(reviewed ? { reviewedBy: PEOPLE.admin.id, reviewedAt: daysFrom(dueAt, 1) } : {}),
          ...(TRANSFERRED.includes(status) ? { transferReference: `seed-transfer-${event}` } : {}),
          ...(status === "paid" ? { paidAt: daysFrom(dueAt, 2) } : {}),
        };
      }),
    );
  },
};

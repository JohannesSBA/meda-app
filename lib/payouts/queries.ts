import { and, asc, eq, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { hostBannedSql } from "@/lib/admin/ban-sql";
import type { Database } from "@/lib/db/client";
import { bookings, eventReports, events, hostPayoutAccounts, hostPayouts, payments, users, type HostPayoutAccountRow, type HostPayoutRow } from "@/lib/db/schema";
import { OPEN_REFUND_STATUSES } from "@/lib/payments/rules";
import { isUuid } from "@/lib/uuid";
import { BANK_CHANGE_HOLD_HOURS, bankHoldUntil, type PayoutFacts, type PayoutReviewReason } from "@/lib/payouts/release";
import type { Earnings } from "@/lib/payouts/rules";

/** Host payout accounts and earnings (issue #59). */

export async function findPayoutAccount(db: Database, userId: string): Promise<HostPayoutAccountRow | null> {
  if (!userId) throw new Error("findPayoutAccount needs the host's id");
  const [row] = await db.select().from(hostPayoutAccounts).where(eq(hostPayoutAccounts.userId, userId));
  return row ?? null;
}

/**
 * Saves the host's payout account, replacing any earlier one. A new account always starts
 * unapproved for split payouts, so a verified host can't swap in someone else's account. Replacing
 * one also makes every payout not yet sent wait BANK_CHANGE_HOLD_HOURS (MED-45). Returns whether
 * it replaced one.
 */
export async function savePayoutAccount(
  db: Database,
  values: Omit<HostPayoutAccountRow, "createdAt" | "updatedAt" | "splitApprovedAt" | "splitApprovedBy" | "replacedAt"> & { now: Date },
): Promise<{ replaced: boolean }> {
  const { now, ...account } = values;
  const unapproved = { splitApprovedAt: null, splitApprovedBy: null };
  return db.transaction(async (tx) => {
    const [saved] = await tx
      .insert(hostPayoutAccounts)
      .values({ ...account, ...unapproved, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: hostPayoutAccounts.userId, set: { ...account, ...unapproved, replacedAt: now, updatedAt: now } })
      .returning({ replacedAt: hostPayoutAccounts.replacedAt });
    const holdUntil = bankHoldUntil(saved.replacedAt);
    if (!holdUntil) return { replaced: false };
    await tx
      .update(hostPayouts)
      .set({ dueAt: holdUntil, updatedAt: now })
      .where(and(eq(hostPayouts.hostId, account.userId), inArray(hostPayouts.status, ["review", "due", "failed"]), lt(hostPayouts.dueAt, holdUntil)));
    return { replaced: true };
  });
}

/** What the event's payments earned its host (lib/payouts/rules.ts, Earnings). */
export async function eventEarnings(db: Database, eventId: string): Promise<Earnings> {
  const [row] = await db
    .select({
      paidSantim: sql<number>`coalesce(sum(${payments.amountSantim}) filter (where ${payments.status} = 'paid'), 0)::bigint`,
      feeSantim: sql<number>`coalesce(sum(${payments.medaFeeSantim}) filter (where ${payments.status} = 'paid'), 0)::bigint`,
      owedByMedaSantim: sql<number>`coalesce(sum(${payments.amountSantim} - ${payments.medaFeeSantim}) filter (where ${payments.status} = 'paid' and ${payments.payoutSubaccountId} is null), 0)::bigint`,
      refundsSantim: sql<number>`coalesce(sum(${payments.amountSantim}) filter (where ${inArray(payments.status, [...OPEN_REFUND_STATUSES])}), 0)::bigint`,
      refundedSantim: sql<number>`coalesce(sum(${payments.amountSantim}) filter (where ${payments.status} = 'refunded'), 0)::bigint`,
    })
    .from(payments)
    .where(eq(payments.eventId, eventId));
  const paidSantim = Number(row?.paidSantim ?? 0);
  const feeSantim = Number(row?.feeSantim ?? 0);
  return {
    paidSantim,
    feeSantim,
    hostSantim: paidSantim - feeSantim,
    owedByMedaSantim: Number(row?.owedByMedaSantim ?? 0),
    refundsSantim: Number(row?.refundsSantim ?? 0),
    refundedSantim: Number(row?.refundedSantim ?? 0),
  };
}

/** Paid payments whose money reached Meda rather than the host (no subaccount on the checkout). */
const heldByMedaSql = sql`${payments.status} = 'paid' and ${payments.payoutSubaccountId} is null`;

/**
 * Events Meda holds a host share for (paid minus fee, above zero) that have no payout decision yet and are ready for one:
 * cancelled, or over at least `delayHours` ago (issue #82) with no bank change hold (MED-45). Oldest first, at most `limit`.
 */
export async function eventsAwaitingPayoutDecision(db: Database, { now, delayHours, limit }: { now: Date; delayHours: number; limit: number }): Promise<string[]> {
  const rows = await db
    .select({ id: events.id })
    .from(events)
    .leftJoin(hostPayouts, eq(hostPayouts.eventId, events.id))
    .leftJoin(hostPayoutAccounts, eq(hostPayoutAccounts.userId, events.organizerId))
    .where(
      and(
        isNull(hostPayouts.id),
        sql`${events.organizerId} is not null`,
        // Only events with a host share left to decide: one whose fee took everything gets no
        // decision row, so it must not keep a place in every batch ahead of later payouts.
        sql`(select coalesce(sum(${payments.amountSantim} - ${payments.medaFeeSantim}), 0) from ${payments} where ${payments.eventId} = ${events.id} and ${heldByMedaSql}) > 0`,
        sql`(${events.cancelledAt} is not null or (${events.startsAt} + make_interval(mins => ${events.durationMinutes}) + make_interval(hours => ${delayHours}) <= ${now} and (${hostPayoutAccounts.replacedAt} is null or ${hostPayoutAccounts.replacedAt} + make_interval(hours => ${BANK_CHANGE_HOLD_HOURS}) <= ${now})))`,
      ),
    )
    .orderBy(asc(events.startsAt))
    .limit(limit);
  return rows.map((row) => row.id);
}

/**
 * Locks the event row (the same first step as booking, cancelling and settling a payment) and
 * gathers what decidePayout needs. Null when the event is gone or never had a host. `hostId` is null
 * when the host deleted their account: the payout is still recorded, without them.
 */
export async function lockPayoutFacts(tx: Database, eventId: string): Promise<(PayoutFacts & { hostId: string | null; feeSantim: number }) | null> {
  const [event] = await tx
    .select({
      organizerId: events.organizerId,
      hostId: users.id,
      startsAt: events.startsAt,
      durationMinutes: events.durationMinutes,
      cancelledAt: events.cancelledAt,
      salesPausedAt: events.salesPausedAt,
      reviewHeldAt: events.reviewHeldAt,
      hostBanned: hostBannedSql(),
    })
    .from(events)
    .leftJoin(users, eq(users.id, events.organizerId))
    .where(eq(events.id, eventId))
    .for("update", { of: events });
  if (!event?.organizerId) return null;
  // Locked, so a bank change happening right now either shows here or waits and then pushes the new payout back.
  const [account] = await tx.select({ replacedAt: hostPayoutAccounts.replacedAt }).from(hostPayoutAccounts).where(eq(hostPayoutAccounts.userId, event.organizerId)).for("share");
  const [money] = await tx
    .select({
      owedSantim: sql<number>`coalesce(sum(${payments.amountSantim} - ${payments.medaFeeSantim}) filter (where ${heldByMedaSql}), 0)::bigint`,
      feeSantim: sql<number>`coalesce(sum(${payments.medaFeeSantim}) filter (where ${heldByMedaSql}), 0)::bigint`,
    })
    .from(payments)
    .where(eq(payments.eventId, eventId));
  // Paid spots come from the payments, which outlive a deleted guest's booking: counting bookings
  // would let a no-show who deleted their account shrink the denominator and skip the review.
  const [paid] = await tx
    .select({ paidSpots: sql<number>`coalesce(sum(${payments.spots}), 0)::int` })
    .from(payments)
    .where(and(eq(payments.eventId, eventId), eq(payments.status, "paid")));
  // Only guests who booked on Meda: a partner checking in people it added by hand proves nothing about the paid ones.
  const [checkedIn] = await tx
    .select({ checkedInSpots: sql<number>`coalesce(sum(${bookings.spots}), 0)::int` })
    .from(bookings)
    .where(and(eq(bookings.eventId, eventId), eq(bookings.status, "confirmed"), isNotNull(bookings.userId), isNotNull(bookings.checkedInAt)));
  const [reports] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(eventReports)
    .where(and(eq(eventReports.eventId, eventId), eq(eventReports.reporterBooked, true), isNull(eventReports.dismissedAt)));
  return {
    hostId: event.hostId,
    event: { startsAt: event.startsAt, durationMinutes: event.durationMinutes, cancelledAt: event.cancelledAt },
    hostBanned: event.hostBanned,
    salesPaused: event.salesPausedAt !== null,
    inReview: event.reviewHeldAt !== null,
    bankHoldUntil: bankHoldUntil(account?.replacedAt ?? null),
    openBookedReports: Number(reports?.count ?? 0),
    owedSantim: Number(money?.owedSantim ?? 0),
    feeSantim: Number(money?.feeSantim ?? 0),
    paidSpots: Number(paid?.paidSpots ?? 0),
    checkedInSpots: Number(checkedIn?.checkedInSpots ?? 0),
  };
}

/** Records the decision for an event once; a second run finds the row and leaves it. */
export async function savePayoutDecision(
  tx: Database,
  row: { eventId: string; hostId: string | null; amountSantim: number; feeSantim: number; status: "review" | "due" | "cancelled"; reviewReason: PayoutReviewReason | null; dueAt: Date; now: Date },
): Promise<boolean> {
  const { now, ...values } = row;
  const inserted = await tx
    .insert(hostPayouts)
    .values({ ...values, createdAt: now, updatedAt: now })
    .onConflictDoNothing({ target: hostPayouts.eventId })
    .returning({ id: hostPayouts.id });
  return inserted.length > 0;
}

/**
 * Payouts not yet sent whose event was cancelled after the decision: that money goes to the
 * guests' refunds (#58), never to the host. Returns how many changed.
 */
export async function cancelPayoutsForCancelledEvents(db: Database, now: Date): Promise<number> {
  const changed = await db
    .update(hostPayouts)
    .set({ status: "cancelled", updatedAt: now })
    .where(
      and(
        inArray(hostPayouts.status, ["review", "due"]),
        // Qualified by hand: Drizzle leaves columns bare in an update's raw SQL (AGENTS.md §17).
        sql`exists (select 1 from ${events} e where e.id = host_payouts.event_id and e.cancelled_at is not null)`,
      ),
    )
    .returning({ id: hostPayouts.id });
  return changed.length;
}

/** The payout recorded for an event, if Meda has decided one. */
export async function findHostPayout(db: Database, eventId: string): Promise<HostPayoutRow | null> {
  const [row] = await db.select().from(hostPayouts).where(eq(hostPayouts.eventId, eventId));
  return row ?? null;
}

export type PayoutForReview = HostPayoutRow & { eventTitle: string | null; paidSpots: number; checkedInSpots: number };

/** Payouts an admin must look at, oldest due first, with the door count that sent them here. */
export async function listPayoutsForReview(db: Database, limit = 50): Promise<PayoutForReview[]> {
  const rows = await db
    .select({
      payout: hostPayouts,
      eventTitle: events.title,
      paidSpots: sql<number>`(select coalesce(sum(p.spots), 0)::int from ${payments} p where p.event_id = host_payouts.event_id and p.status = 'paid')`,
      checkedInSpots: sql<number>`(select coalesce(sum(b.spots), 0)::int from ${bookings} b where b.event_id = host_payouts.event_id and b.status = 'confirmed' and b.user_id is not null and b.checked_in_at is not null)`,
    })
    .from(hostPayouts)
    .leftJoin(events, eq(events.id, hostPayouts.eventId))
    .where(eq(hostPayouts.status, "review"))
    .orderBy(asc(hostPayouts.dueAt))
    .limit(limit);
  return rows.map(({ payout, eventTitle, paidSpots, checkedInSpots }) => ({ ...payout, eventTitle, paidSpots: Number(paidSpots), checkedInSpots: Number(checkedInSpots) }));
}

/**
 * An admin's call on a payout under review: release it (it becomes due) or stop it (cancelled;
 * the admin then deletes the event so the guests are owed refunds). Only a payout still under
 * review changes. Returns the row, or null if it wasn't under review.
 */
export async function reviewPayout(
  tx: Database,
  { payoutId, adminId, release, now }: { payoutId: string; adminId: string; release: boolean; now: Date },
): Promise<{ payout: HostPayoutRow; refundsOwed: number } | null> {
  if (!isUuid(payoutId)) return null;
  // Event first, then the payout row: the order account deletion and checkout use, so none of
  // them can deadlock with this. A payout's event never changes, so reading it unlocked is safe.
  const [target] = await tx.select({ eventId: hostPayouts.eventId }).from(hostPayouts).where(eq(hostPayouts.id, payoutId));
  if (!target) return null;
  if (target.eventId) await tx.select({ id: events.id }).from(events).where(eq(events.id, target.eventId)).for("update");
  const [row] = await tx
    .update(hostPayouts)
    .set({ status: release ? "due" : "cancelled", reviewedBy: adminId, reviewedAt: now, updatedAt: now })
    .where(and(eq(hostPayouts.id, payoutId), eq(hostPayouts.status, "review")))
    .returning();
  if (!row) return null;
  // Stopping means the event didn't happen: the guests' money is theirs again, and goes on the
  // refunds list. The event is over, so cancelling it (which refunds too) is no longer possible.
  // The event lock above also keeps a payment settling right now from slipping past as paid.
  if (release || !row.eventId) return { payout: row, refundsOwed: 0 };
  const owed = await tx
    .update(payments)
    .set({ status: "refund_due", updatedAt: now })
    .where(and(eq(payments.eventId, row.eventId), eq(payments.status, "paid"), isNull(payments.payoutSubaccountId)))
    .returning({ id: payments.id });
  return { payout: row, refundsOwed: owed.length };
}

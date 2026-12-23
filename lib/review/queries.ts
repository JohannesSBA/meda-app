import { and, asc, eq, gt, isNotNull, ne, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, events, hostPayoutAccounts, userProfiles } from "@/lib/db/schema";
import { normalizeAccountName, REVIEW_FLAGS, type ListingFacts, type ReviewFlag, type ReviewPolicy } from "@/lib/review/rules";

/**
 * Data for red-flag review (issue #86). Call inside the transaction that publishes or edits the
 * event; for a paid event, checkHostCanSell has already taken the per-host lock, so two publishes
 * at once count each other.
 */
export async function loadListingFacts(
  db: Database,
  { hostId, exceptEventId, now, policy }: { hostId: string; exceptEventId?: string; now: Date; policy: ReviewPolicy },
): Promise<ListingFacts> {
  const [profile] = await db.select({ createdAt: userProfiles.createdAt }).from(userProfiles).where(eq(userProfiles.userId, hostId));
  const [account] = await db.select().from(hostPayoutAccounts).where(eq(hostPayoutAccounts.userId, hostId));
  const since = new Date(now.getTime() - policy.burstHours * 60 * 60 * 1000);
  const [recent] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(events)
    .where(
      and(
        eq(events.organizerId, hostId),
        gt(events.priceSantim, 0),
        eq(events.payment, "online"),
        gt(events.createdAt, since),
        exceptEventId ? ne(events.id, exceptEventId) : undefined,
      ),
    );
  // Meda keeps only the last four digits, so look for the same bank and digits, then compare names.
  const lookalikes = account
    ? await db
        .select({ accountName: hostPayoutAccounts.accountName })
        .from(hostPayoutAccounts)
        .where(
          and(
            ne(hostPayoutAccounts.userId, hostId),
            eq(hostPayoutAccounts.bankCode, account.bankCode),
            eq(hostPayoutAccounts.accountLast4, account.accountLast4),
          ),
        )
    : [];
  const mine = account ? normalizeAccountName(account.accountName) : "";
  return {
    hostSince: profile?.createdAt ?? null,
    verified: Boolean(account?.splitApprovedAt),
    // This event counts too: it is being put on sale now.
    recentPaidEvents: Number(recent?.count ?? 0) + 1,
    sharedPayoutAccount: lookalikes.some((other) => normalizeAccountName(other.accountName) === mine),
  };
}

/** Guests with a confirmed booking on an event sold on Meda: people who paid. Ones a partner added by hand, or who pay the partner directly, paid nothing here. */
export async function countPaidGuests(db: Database, eventId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .where(and(eq(bookings.eventId, eventId), eq(bookings.status, "confirmed"), isNotNull(bookings.userId), gt(events.priceSantim, 0), eq(events.payment, "online")));
  return Number(row?.count ?? 0);
}

/**
 * Holds the event for an admin, adding `flags` to any it already has. Returns true only when
 * this call started the hold, so the host is notified once. Call under the event's row lock.
 */
export async function holdForReview(db: Database, { eventId, flags, now }: { eventId: string; flags: ReviewFlag[]; now: Date }): Promise<boolean> {
  if (flags.length === 0) throw new Error("holdForReview needs at least one flag");
  const [before] = await db.select({ heldAt: events.reviewHeldAt, flags: events.reviewFlags }).from(events).where(eq(events.id, eventId));
  if (!before) throw new Error(`holdForReview: event ${eventId} not found`);
  const merged = REVIEW_FLAGS.filter((flag) => flags.includes(flag) || (before.heldAt !== null && before.flags.includes(flag)));
  await db
    .update(events)
    .set({ reviewHeldAt: before.heldAt ?? now, reviewFlags: merged })
    .where(eq(events.id, eventId));
  return before.heldAt === null;
}

/** Lets the event go live. Returns false when it wasn't held. Call under the event's row lock. */
export async function clearReview(db: Database, eventId: string): Promise<boolean> {
  const rows = await db
    .update(events)
    .set({ reviewHeldAt: null })
    .where(and(eq(events.id, eventId), sql`${events.reviewHeldAt} is not null`))
    .returning({ id: events.id });
  return rows.length > 0;
}

/** An event waiting for an admin, as /admin/reviews shows it. */
export type EventInReview = {
  eventId: string;
  title: string;
  startsAt: Date;
  priceSantim: number;
  capacity: number;
  heldAt: Date;
  flags: ReviewFlag[];
  hostId: string | null;
  hostName: string | null;
  hostSince: Date | null;
  paidGuests: number;
};

/** Events held for review that aren't cancelled, oldest hold first. */
export async function listEventsInReview(db: Database, { limit }: { limit: number }): Promise<EventInReview[]> {
  const rows = await db
    .select({
      eventId: events.id,
      title: events.title,
      startsAt: events.startsAt,
      priceSantim: events.priceSantim,
      capacity: events.capacity,
      heldAt: events.reviewHeldAt,
      flags: events.reviewFlags,
      hostId: events.organizerId,
      hostName: userProfiles.name,
      hostSince: userProfiles.createdAt,
      paidGuests: sql<number>`(select count(*)::int from ${bookings} b where b.event_id = ${events.id} and b.status = 'confirmed' and b.user_id is not null and ${events.priceSantim} > 0 and ${events.payment} = 'online')`,
    })
    .from(events)
    .leftJoin(userProfiles, eq(userProfiles.userId, events.organizerId))
    .where(and(sql`${events.reviewHeldAt} is not null`, sql`${events.cancelledAt} is null`))
    .orderBy(asc(events.reviewHeldAt), asc(events.id))
    .limit(limit);
  return rows.map((row) => {
    if (!row.heldAt) throw new Error(`Event ${row.eventId} is listed for review without a hold`);
    return { ...row, heldAt: row.heldAt, paidGuests: Number(row.paidGuests) };
  });
}

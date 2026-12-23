import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { keepBannedHostsEventsHidden } from "@/lib/admin/ban-sql";
import { forgetAccountInLog } from "@/lib/admin/queries";
import { CODE_PURPOSES, codeIdentifier } from "@/lib/auth/codes";
import { liveBookingSql } from "@/lib/bookings/queries";
import type { Database } from "@/lib/db/client";
import { accountBans, bookings, events, groupMembers, groups, payments, users, verifications } from "@/lib/db/schema";
import { markRefundDue } from "@/lib/payments/queries";

/**
 * Deletes a person's account and everything that is only theirs, by the foreign keys to `users` in
 * lib/db/schema.ts. What must outlive them (payments, payouts, reports, a partner and its deal, the
 * admin log) stays without their name. Their payout account at Chapa stays with Chapa. Events they
 * host stay, so other people's bookings survive; a banned host's stay hidden.
 *
 * A group they were the only organizer of, with others still in it, gets its longest-standing
 * member as organizer (issue #56), so no group is left unrun. Leaving refuses that case instead
 * (decideLeave), but a deleted account can't hand over first.
 *
 * Their live bookings on events that haven't started are cancelled first, as if they cancelled
 * each one (issue #88): paid ones become refund_due, so the money goes back to the payment's
 * method even though the account is gone. Returns those payments' tx_refs for the caller to
 * alert the owner about.
 *
 * One transaction, locking in the order the rest of Meda does: first the person's groups (and
 * groups they verified as an admin), in id order, as lib/groups/members.ts does for one group, so
 * nobody leaves or is promoted while we pick the new organizer; then the events of those
 * bookings, in id order; then bookings and payments. Groups come before events because deleting
 * a group locks it and then updates its events (events.group_id is set null).
 * A new column that holds a person's id needs a foreign key to `users`, or a line here.
 */
export async function deleteAccountData(db: Database, { userId, now }: { userId: string; now: Date }): Promise<{ refundDue: string[] }> {
  if (!userId) throw new Error("deleteAccountData needs the person's id");
  return db.transaction(async (tx) => {
    await tx.execute(sql`
      select ${groups.id} from ${groups}
      where ${groups.id} in (select ${groupMembers.groupId} from ${groupMembers} where ${groupMembers.userId} = ${userId})
        or ${groups.verifiedBy} = ${userId}
      order by ${groups.id}
      for update
    `);
    const refundDue = await cancelUpcomingBookings(tx, { userId, now });
    await leaveGroups(tx, userId);
    await keepBannedHostsEventsHidden(tx, { userId, now });
    // Payments stay as money records, without who paid.
    await tx.update(payments).set({ payerEmail: null }).where(eq(payments.userId, userId));
    // The admin log keeps that the account was acted on, but not their name (issue #80).
    await forgetAccountInLog(tx, userId);
    // Takes everything that is only theirs with it, and leaves the money records, reports and decisions
    // that must outlive them without a name: the foreign keys in lib/db/schema.ts say which.
    const [account] = await tx.delete(users).where(eq(users.id, userId)).returning({ email: users.email });
    if (account) await tx.delete(verifications).where(inArray(verifications.identifier, CODE_PURPOSES.map((purpose) => codeIdentifier(purpose, account.email))));
    return { refundDue };
  });
}

/**
 * Cancels the person's live bookings on events that haven't started and marks their paid payments
 * refund_due. A booking already checked in is left alone: they came.
 *
 * Every event this deletion will write is locked here, in one statement in id order: those
 * bookings' events, the events of the person's groups, which leaveGroups updates (group_id set
 * null) if it deletes a group left empty, and a banned host's own events, which are marked so they
 * stay hidden. Locking more events later, out of order,
 * could deadlock with another deletion.
 */
async function cancelUpcomingBookings(tx: Database, { userId, now }: { userId: string; now: Date }): Promise<string[]> {
  const myGroups = tx.select({ groupId: groupMembers.groupId }).from(groupMembers).where(eq(groupMembers.userId, userId));
  const myLiveBookings = tx.select({ eventId: bookings.eventId }).from(bookings).where(and(eq(bookings.userId, userId), liveBookingSql("bookings", now)));
  const banned = tx.select({ userId: accountBans.userId }).from(accountBans).where(eq(accountBans.userId, userId));
  const locked = await tx
    .select({ id: events.id, startsAt: events.startsAt })
    .from(events)
    .where(or(inArray(events.id, myLiveBookings), inArray(events.groupId, myGroups), inArray(events.organizerId, banned)))
    .orderBy(events.id)
    .for("update");
  const upcoming = locked.filter((event) => event.startsAt.getTime() > now.getTime()).map((event) => event.id);
  if (upcoming.length === 0) return [];
  // Re-read under the locks: a booking can't change once its event is locked.
  const cancelled = await tx
    .update(bookings)
    .set({ status: "cancelled", holdExpiresAt: null, cancelledAt: now, updatedAt: now })
    .where(and(eq(bookings.userId, userId), inArray(bookings.eventId, upcoming), isNull(bookings.checkedInAt), liveBookingSql("bookings", now)))
    .returning({ id: bookings.id });
  const refundDue: string[] = [];
  for (const booking of cancelled) refundDue.push(...(await markRefundDue(tx, { bookingId: booking.id, now })));
  return refundDue;
}

/**
 * Takes the person out of their groups. Someone else runs a group they ran alone, and a group left
 * empty is deleted.
 */
async function leaveGroups(tx: Database, userId: string): Promise<void> {
  // Reads see the rows as they were before this statement, so the person still counts here.
  await tx.execute(sql`
    with promoted as (
      update ${groupMembers} set role = 'organizer'
      where (group_id, user_id) in (
        select distinct on (heir.group_id) heir.group_id, heir.user_id
        from ${groupMembers} heir
        join ${groupMembers} leaving
          on leaving.group_id = heir.group_id and leaving.user_id = ${userId} and leaving.role = 'organizer'
        where heir.user_id <> ${userId}
          and not exists (
            select 1 from ${groupMembers} other
            where other.group_id = heir.group_id and other.user_id <> ${userId} and other.role = 'organizer'
          )
        order by heir.group_id, heir.joined_at, heir.user_id
      )
    ),
    left_groups as (
      delete from ${groupMembers} where ${groupMembers.userId} = ${userId} returning ${groupMembers.groupId}
    )
    delete from ${groups}
    where ${groups.id} in (select group_id from left_groups)
      -- The CTE above hasn't taken effect for this read, so skip the person's own row.
      and not exists (
        select 1 from ${groupMembers} other
        where other.group_id = ${groups.id} and other.user_id <> ${userId}
      )
  `);
}

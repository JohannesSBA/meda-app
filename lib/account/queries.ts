import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { forgetAccountInLog } from "@/lib/admin/queries";
import { liveBookingSql } from "@/lib/bookings/queries";
import { CODE_PURPOSES, codeIdentifier } from "@/lib/auth/codes";
import type { Database } from "@/lib/db/client";
import { accountBans, featureFlagChanges, bookings, eventReports, events, groupMembers, groups, hostLimits, hostMessages, hostPayoutAccounts, hostPayouts, notifications, organizationMembers, payments, profilePictures, userProfiles, users, verifications } from "@/lib/db/schema";
import { markRefundDue } from "@/lib/payments/queries";

/**
 * Deletes a person's account: how they sign in, their sessions, their bookings, group
 * memberships, notifications, profile picture, ban record, partner membership, payout account (their Chapa subaccount stays with Chapa) and remembered name, and who made their payments, and any group that has no one left in it. Events they host stay, so other
 * people's bookings survive.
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
 * Every new table keyed by a user id should be added here.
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
    await tx.update(featureFlagChanges).set({ actorId: null }).where(eq(featureFlagChanges.actorId, userId));
    await removeEverything(tx, userId);
    // An admin who verified groups leaves: the groups stay verified, without who did it (issue #79).
    // Its own statement, after the deletes, so it never touches a row they just removed.
    await tx.update(groups).set({ verifiedBy: null }).where(eq(groups.verifiedBy, userId));
    // Likewise payouts an admin reviewed keep the decision, without who made it (issue #82).
    await tx.update(hostPayouts).set({ reviewedBy: null }).where(eq(hostPayouts.reviewedBy, userId));
    // And reports an admin dismissed stay dismissed (issue #85).
    await tx.update(eventReports).set({ dismissedBy: null }).where(eq(eventReports.dismissedBy, userId));
    // The admin log keeps that the account was acted on, but not their name (issue #80).
    await forgetAccountInLog(tx, userId);
    // Takes their password and every session with it.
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
 * bookings' events, and the events of the person's groups, which removeEverything updates
 * (group_id set null) if it deletes a group left empty. Locking more events later, out of order,
 * could deadlock with another deletion.
 */
async function cancelUpcomingBookings(tx: Database, { userId, now }: { userId: string; now: Date }): Promise<string[]> {
  const myGroups = tx.select({ groupId: groupMembers.groupId }).from(groupMembers).where(eq(groupMembers.userId, userId));
  const myLiveBookings = tx.select({ eventId: bookings.eventId }).from(bookings).where(and(eq(bookings.userId, userId), liveBookingSql("bookings", now)));
  const locked = await tx
    .select({ id: events.id, startsAt: events.startsAt })
    .from(events)
    .where(or(inArray(events.id, myLiveBookings), inArray(events.groupId, myGroups)))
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

async function removeEverything(tx: Database, userId: string): Promise<void> {
  await tx.execute(sql`
    with removed_bookings as (
      delete from ${bookings} where ${bookings.userId} = ${userId}
    ),
    removed_notifications as (
      delete from ${notifications} where ${notifications.userId} = ${userId}
    ),
    removed_host_messages as (
      delete from ${hostMessages} where ${hostMessages.hostId} = ${userId}
    ),
    removed_payout_account as (
      delete from ${hostPayoutAccounts} where ${hostPayoutAccounts.userId} = ${userId}
    ),
    removed_host_limits as (
      delete from ${hostLimits} where ${hostLimits.userId} = ${userId}
    ),
    removed_picture as (
      delete from ${profilePictures} where ${profilePictures.userId} = ${userId}
    ),
    removed_ban as (
      delete from ${accountBans} where ${accountBans.userId} = ${userId}
    ),
    -- Payments are money records and stay, without who paid. Their bookings go above, so the link
    -- goes here too: in one statement this update, not the foreign key's set null, decides the row.
    anonymised_payments as (
      update ${payments} set user_id = null, payer_email = null, booking_id = null where ${payments.userId} = ${userId}
    ),
    -- Reports they sent stay, so a paused event's evidence isn't lost, without who sent them (issue #85).
    anonymised_reports as (
      update ${eventReports} set reporter_id = null where ${eventReports.reporterId} = ${userId}
    ),
    -- Payouts are money records too (issue #82): they stay, without the host.
    anonymised_payouts as (
      update ${hostPayouts} set host_id = null where ${hostPayouts.hostId} = ${userId}
    ),
    -- The partner and its deal stay as Meda's business record; an admin can invite a new owner (MED-17).
    removed_partner_membership as (
      delete from ${organizationMembers} where ${organizationMembers.userId} = ${userId}
    ),
    removed_profile as (
      delete from ${userProfiles} where ${userProfiles.userId} = ${userId}
    ),
    -- Reads see the rows as they were before this statement, so the person still counts here.
    promoted as (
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

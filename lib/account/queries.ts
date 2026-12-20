import { eq, sql } from "drizzle-orm";
import { forgetAccountInLog } from "@/lib/admin/queries";
import type { Database } from "@/lib/db/client";
import { accountBans, bookings, eventReports, groupMembers, groups, hostLimits, hostMessages, hostPayoutAccounts, hostPayouts, notifications, payments, profilePictures, userProfiles } from "@/lib/db/schema";

/**
 * Removes what Meda keeps about a person whose account was deleted: their bookings, group
 * memberships, notifications, profile picture, ban record, payout account (their Chapa subaccount stays with Chapa) and remembered name, and who made their payments, and any group that has no one left in it. Events they host stay, so other
 * people's bookings survive.
 *
 * A group they were the only organizer of, with others still in it, gets its longest-standing
 * member as organizer (issue #56), so no group is left unrun. Leaving refuses that case instead
 * (decideLeave), but a deleted account can't hand over first.
 *
 * One transaction: it first locks the person's groups, in id order, as lib/groups/members.ts
 * does for one group, so nobody leaves or is promoted while we pick the new organizer.
 * Every new table keyed by a user id should be added here.
 */
export async function deleteAccountData(db: Database, userId: string): Promise<void> {
  if (!userId) throw new Error("deleteAccountData needs the person's id");
  await db.transaction(async (tx) => {
    await tx.execute(sql`
      select ${groups.id} from ${groups}
      where ${groups.id} in (select ${groupMembers.groupId} from ${groupMembers} where ${groupMembers.userId} = ${userId})
      order by ${groups.id}
      for update
    `);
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
  });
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
    -- Payments are money records and stay, without who paid.
    anonymised_payments as (
      update ${payments} set user_id = null, payer_email = null where ${payments.userId} = ${userId}
    ),
    -- Reports they sent stay, so a paused event's evidence isn't lost, without who sent them (issue #85).
    anonymised_reports as (
      update ${eventReports} set reporter_id = null where ${eventReports.reporterId} = ${userId}
    ),
    -- Payouts are money records too (issue #82): they stay, without the host.
    anonymised_payouts as (
      update ${hostPayouts} set host_id = null where ${hostPayouts.hostId} = ${userId}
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

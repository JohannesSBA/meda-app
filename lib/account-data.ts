import { sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, groupMembers, groups, notifications, profilePictures } from "@/lib/db/schema";

/**
 * Removes what Meda keeps about a person whose account was deleted: their bookings, group
 * memberships, notifications and profile picture, and any group that has no one left in it. Events they host stay, so other
 * people's bookings survive. One statement, because the Neon HTTP driver has no transactions.
 * Every new table keyed by a user id should be added here.
 */
export async function deleteAccountData(db: Database, userId: string): Promise<void> {
  if (!userId) throw new Error("deleteAccountData needs the person's id");
  await db.execute(sql`
    with removed_bookings as (
      delete from ${bookings} where ${bookings.userId} = ${userId}
    ),
    removed_notifications as (
      delete from ${notifications} where ${notifications.userId} = ${userId}
    ),
    removed_picture as (
      delete from ${profilePictures} where ${profilePictures.userId} = ${userId}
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

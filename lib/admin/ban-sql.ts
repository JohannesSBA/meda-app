import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { accountBans, events } from "@/lib/db/schema";

/**
 * True when the event's host is banned (issue #80). Their events are hidden from browsing, the
 * map, the dashboard, group pages and the event page, and can't be booked, until an admin lifts
 * the ban. When a banned host deletes their account, their events stay hidden for good; other
 * deleted accounts' events are never hidden by this.
 */
export function hostBannedSql(): SQL<boolean> {
  return sql<boolean>`(${events.bannedHostLeftAt} is not null or exists (select 1 from ${accountBans} where ${accountBans.userId} = ${events.organizerId}))`;
}

/** Keeps a banned host's events hidden once their account, and the ban with it, is deleted. Call in the deletion's transaction, with those events locked. */
export async function keepBannedHostsEventsHidden(tx: Database, { userId, now }: { userId: string; now: Date }): Promise<void> {
  await tx
    .update(events)
    .set({ bannedHostLeftAt: now })
    .where(and(eq(events.organizerId, userId), inArray(events.organizerId, tx.select({ userId: accountBans.userId }).from(accountBans).where(eq(accountBans.userId, userId)))));
}

/** The opposite of hostBannedSql, for a `where`. */
export function hostNotBannedSql(): SQL<boolean> {
  return sql<boolean>`not ${hostBannedSql()}`;
}

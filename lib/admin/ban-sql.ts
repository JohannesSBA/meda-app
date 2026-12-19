import { sql, type SQL } from "drizzle-orm";
import { accountBans, events } from "@/lib/db/schema";

/**
 * True when the event's host is banned (issue #80). Their events are hidden from browsing, the
 * map, the dashboard, group pages and the event page, and can't be booked, until an admin lifts
 * the ban. Events with no host (an account that was deleted) are never hidden by this.
 */
export function hostBannedSql(): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${accountBans} where ${accountBans.userId} = ${events.organizerId})`;
}

/** The opposite of hostBannedSql, for a `where`. */
export function hostNotBannedSql(): SQL<boolean> {
  return sql<boolean>`not ${hostBannedSql()}`;
}

import { sql, type SQL } from "drizzle-orm";
import { events, organizations } from "@/lib/db/schema";

/** True when an admin paused the partner the event belongs to (MED-18). For queries on `events`. */
export function partnerPausedSql(): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${organizations} where ${organizations.id} = ${events.organizationId} and ${organizations.pausedAt} is not null)`;
}

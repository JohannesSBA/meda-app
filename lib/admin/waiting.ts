import "server-only";
import { and, countDistinct, count, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { getDb, type Database } from "@/lib/db/client";
import { eventReports, events, hostPayouts, payments } from "@/lib/db/schema";
import { withErrorReporting } from "@/lib/errors";
import { OPEN_REFUND_STATUSES } from "@/lib/payments/rules";

/** What waits for an admin's answer, by the page that answers it. */
export const WAITING_KINDS = ["refunds", "payouts", "reports", "reviews"] as const;
export type Waiting = Record<(typeof WAITING_KINDS)[number], number>;

/** How many rows each of the four pages would list. Trusts its caller to have checked the admin. */
export async function countWaiting(db: Database): Promise<Waiting> {
  const [[refunds], [payouts], [reports], [reviews]] = await Promise.all([
    db.select({ n: count() }).from(payments).where(inArray(payments.status, [...OPEN_REFUND_STATUSES])),
    db.select({ n: count() }).from(hostPayouts).where(eq(hostPayouts.status, "review")),
    db.select({ n: countDistinct(eventReports.eventId) }).from(eventReports).where(isNull(eventReports.dismissedAt)),
    db.select({ n: count() }).from(events).where(and(isNotNull(events.reviewHeldAt), isNull(events.cancelledAt))),
  ]);
  return { refunds: refunds?.n ?? 0, payouts: payouts?.n ?? 0, reports: reports?.n ?? 0, reviews: reviews?.n ?? 0 };
}

export const loadWaiting = withErrorReporting({ operation: "admin.waiting" }, () => countWaiting(getDb()));

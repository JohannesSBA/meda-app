import { and, count, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, eventReports, events, hostPayouts, userProfiles } from "@/lib/db/schema";
import type { ReportInput, ReportReason } from "@/lib/reports/rules";

/** Whether `userId` already reported the event (dismissed reports included: one report per person). */
export async function hasReported(db: Database, { eventId, userId }: { eventId: string; userId: string }): Promise<boolean> {
  const [row] = await db
    .select({ id: eventReports.id })
    .from(eventReports)
    .where(and(eq(eventReports.eventId, eventId), eq(eventReports.reporterId, userId)));
  return row !== undefined;
}

/** How many reports `userId` sent since `since`, across all events. */
export async function reportsSince(db: Database, { userId, since }: { userId: string; since: Date }): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(eventReports)
    .where(and(eq(eventReports.reporterId, userId), gte(eventReports.createdAt, since)));
  return row?.count ?? 0;
}

/** Whether `userId` holds a confirmed booking for the event: only such guests' reports can pause it. */
export async function hasConfirmedBooking(db: Database, { eventId, userId }: { eventId: string; userId: string }): Promise<boolean> {
  const [row] = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.eventId, eventId), eq(bookings.userId, userId), eq(bookings.status, "confirmed")));
  return row !== undefined;
}

export async function insertReport(
  db: Database,
  { eventId, userId, input, reporterBooked, now }: { eventId: string; userId: string; input: ReportInput; reporterBooked: boolean; now: Date },
): Promise<void> {
  await db.insert(eventReports).values({ eventId, reporterId: userId, reason: input.reason, note: input.note, reporterBooked, createdAt: now });
}

/** Open (not dismissed) reports on the event from guests who had booked. */
export async function openBookedReports(db: Database, eventId: string): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(eventReports)
    .where(and(eq(eventReports.eventId, eventId), isNull(eventReports.dismissedAt), eq(eventReports.reporterBooked, true)));
  return row?.count ?? 0;
}

/**
 * Serializes one person's reports (issue #85): their reports on different events lock different
 * event rows, so without this two at once could both pass the daily limit. Call first in the transaction.
 */
export async function lockReporter(tx: Database, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`event-report:${userId}`}))`);
}

/**
 * A payout Meda already decided to send but hasn't (due, or a failed transfer to retry) goes back
 * to an admin once the event is reported. One already being sent or paid can't be stopped here.
 * Call under the event lock.
 */
export async function holdPayoutForReports(tx: Database, { eventId, now }: { eventId: string; now: Date }): Promise<boolean> {
  const rows = await tx
    .update(hostPayouts)
    .set({ status: "review", reviewReason: "reported", reviewedBy: null, reviewedAt: null, updatedAt: now })
    .where(and(eq(hostPayouts.eventId, eventId), inArray(hostPayouts.status, ["due", "failed"])))
    .returning({ id: hostPayouts.id });
  return rows.length > 0;
}

/** Pauses sales once; returns true only for the call that paused them, so the host is told once. */
export async function pauseSales(db: Database, { eventId, now }: { eventId: string; now: Date }): Promise<boolean> {
  const rows = await db
    .update(events)
    .set({ salesPausedAt: now })
    .where(and(eq(events.id, eventId), isNull(events.salesPausedAt)))
    .returning({ id: events.id });
  return rows.length > 0;
}

/**
 * Dismisses the event's open reports and reopens sales. Returns how many reports it dismissed and
 * whether sales had been paused. Call inside a transaction that locked the event row.
 */
export async function dismissReports(
  db: Database,
  { eventId, adminId, now }: { eventId: string; adminId: string; now: Date },
): Promise<{ dismissed: number; wasPaused: boolean }> {
  const dismissed = await db
    .update(eventReports)
    .set({ dismissedAt: now, dismissedBy: adminId })
    .where(and(eq(eventReports.eventId, eventId), isNull(eventReports.dismissedAt)))
    .returning({ id: eventReports.id });
  const reopened = await db
    .update(events)
    .set({ salesPausedAt: null })
    .where(and(eq(events.id, eventId), sql`${events.salesPausedAt} is not null`))
    .returning({ id: events.id });
  return { dismissed: dismissed.length, wasPaused: reopened.length > 0 };
}

/** One report, as an admin sees it. Reporters' names show only to admins. */
export type ReportView = { reason: ReportReason; note: string | null; reporterName: string | null; reporterBooked: boolean; createdAt: Date };

/** An event with open reports, for the admin's list. */
export type ReportedEvent = {
  eventId: string;
  title: string;
  startsAt: Date;
  cancelledAt: Date | null;
  salesPausedAt: Date | null;
  hostId: string | null;
  hostName: string | null;
  reports: ReportView[];
};

/** Events with open reports, paused ones first, then the most recently reported. At most `limit`. */
export async function listReportedEvents(db: Database, { limit }: { limit: number }): Promise<ReportedEvent[]> {
  const latest = sql<Date>`max(${eventReports.createdAt})`.as("latest");
  const reported = db
    .select({ eventId: eventReports.eventId, latest })
    .from(eventReports)
    .where(isNull(eventReports.dismissedAt))
    .groupBy(eventReports.eventId)
    .as("reported");
  const rows = await db
    .select({
      eventId: events.id,
      title: events.title,
      startsAt: events.startsAt,
      cancelledAt: events.cancelledAt,
      salesPausedAt: events.salesPausedAt,
      hostId: events.organizerId,
      hostName: userProfiles.name,
    })
    .from(reported)
    .innerJoin(events, eq(events.id, reported.eventId))
    .leftJoin(userProfiles, eq(userProfiles.userId, events.organizerId))
    .orderBy(sql`${events.salesPausedAt} is null`, desc(reported.latest), events.id)
    .limit(limit);
  if (rows.length === 0) return [];
  const reports = await db
    .select({
      eventId: eventReports.eventId,
      reason: eventReports.reason,
      note: eventReports.note,
      reporterName: userProfiles.name,
      reporterBooked: eventReports.reporterBooked,
      createdAt: eventReports.createdAt,
    })
    .from(eventReports)
    .leftJoin(userProfiles, eq(userProfiles.userId, eventReports.reporterId))
    .where(and(isNull(eventReports.dismissedAt), inArray(eventReports.eventId, rows.map((row) => row.eventId))))
    .orderBy(desc(eventReports.createdAt));
  const byEvent = new Map<string, ReportView[]>();
  for (const { eventId, ...report } of reports) byEvent.set(eventId, [...(byEvent.get(eventId) ?? []), report]);
  return rows.map((row) => ({ ...row, reports: byEvent.get(row.eventId) ?? [] }));
}

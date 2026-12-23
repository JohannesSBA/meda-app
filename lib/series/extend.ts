import { and, asc, eq, gte, isNull, notExists, or } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { accountBans, events, eventSeries, organizationMembers, organizations } from "@/lib/db/schema";
import { NEW_EVENT_LIMITS } from "@/lib/events/new-event";
import { onlinePriceSantim } from "@/lib/events/payment";
import { readFeatureFlag } from "@/lib/feature-flags/queries";
import { checkHostCanSell } from "@/lib/hosts/check";
import { lockWorkspace } from "@/lib/organizations/queries";
import { reviewNewEvents } from "@/lib/review/check";
import type { ReviewFlag } from "@/lib/review/rules";
import { insertSeriesDates, seriesEvent } from "@/lib/series/queries";
import { seriesDates } from "@/lib/series/rules";
import { addisAbabaDate } from "@/lib/time";

/** Keeping the dates of running series filled 12 weeks ahead (MED-55). */

export type RunningSeries = { seriesId: string; /** Who is paid for its dates. */ ownerId: string };

/** Series that may still get dates: not over, and of a partner that isn't paused and has an owner who isn't banned. None while recurring events are off. */
export async function listRunningSeries(db: Database, now: Date): Promise<RunningSeries[]> {
  if (!(await readFeatureFlag(db, "recurring_events"))) return [];
  return db
    .select({ seriesId: eventSeries.id, ownerId: organizationMembers.userId })
    .from(eventSeries)
    .innerJoin(organizations, eq(organizations.id, eventSeries.organizationId))
    .innerJoin(organizationMembers, and(eq(organizationMembers.organizationId, organizations.id), eq(organizationMembers.role, "owner")))
    .where(
      and(
        isNull(organizations.pausedAt),
        or(isNull(eventSeries.endsOn), gte(eventSeries.endsOn, addisAbabaDate(now))),
        notExists(db.select({ userId: accountBans.userId }).from(accountBans).where(eq(accountBans.userId, organizationMembers.userId))),
      ),
    )
    .orderBy(asc(eventSeries.id));
}

export type ExtendedSeries = { title: string; eventIds: string[]; /** Dates the owner can't put on sale yet, tried again tomorrow. */ waiting: number; inReview: ReviewFlag[] };

/**
 * Adds the dates the series is missing, soonest first. A cancelled date keeps its row, so it doesn't come
 * back, and running it again adds nothing. Stops at the first date a new host's caps don't allow. Locks the
 * partner, then the series, like a change to it (lib/series/change.ts).
 */
export async function extendSeries(db: Database, { seriesId, ownerId, now }: RunningSeries & { now: Date }): Promise<ExtendedSeries | null> {
  return db.transaction(async (tx) => {
    const workspace = await lockWorkspace(tx, ownerId);
    if (!workspace || workspace.pausedAt || workspace.ownerId !== ownerId) return null;
    const [series] = await tx.select().from(eventSeries).where(and(eq(eventSeries.id, seriesId), eq(eventSeries.organizationId, workspace.organizationId))).for("update");
    if (!series) return null;
    const rows = await tx.select({ date: events.seriesDate }).from(events).where(eq(events.seriesId, seriesId));
    const existing = new Set(rows.map((row) => row.date));
    const earliest = now.getTime() + NEW_EVENT_LIMITS.earliestStartMinutes * 60_000;
    const missing = seriesDates(series, addisAbabaDate(now)).filter((date) => !existing.has(date) && seriesEvent(series, date, ownerId).startsAt.getTime() >= earliest);

    const priceSantim = onlinePriceSantim(series);
    const eventIds: string[] = [];
    for (const date of missing) {
      if (await checkHostCanSell(tx, { hostId: ownerId, input: { capacity: series.capacity, priceSantim }, now })) break;
      eventIds.push(...(await insertSeriesDates(tx, { series, dates: [date], organizerId: ownerId })));
    }
    const inReview = eventIds.length > 0 ? await reviewNewEvents(tx, { eventIds, hostId: ownerId, priceSantim, now }) : [];
    return { title: series.title, eventIds, waiting: missing.length - eventIds.length, inReview };
  });
}

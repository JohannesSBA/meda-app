import { and, count, countDistinct, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { securityEvents, users } from "@/lib/db/schema";
import { hourOf, SECURITY_LOG_DAYS, SECURITY_REPORT_DAYS, type AccountEventKind, type AnyLimit } from "@/lib/security-log/rules";

const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * 24 * 60 * 60_000);

type Happened = { userId: string | null; now: Date } & ({ kind: AccountEventKind } | { kind: "refused"; limit: AnyLimit; times: number });

/** One row per hour, kind, limit and account, with how often: an attack fills a few rows, not millions. */
export async function saveSecurityEvent(db: Database, { userId, now, ...event }: Happened): Promise<void> {
  const { limit, times } = event.kind === "refused" ? event : { limit: null, times: 1 };
  await db
    .insert(securityEvents)
    .values({ kind: event.kind, limit, userId, times, hour: hourOf(now) })
    .onConflictDoUpdate({ target: [securityEvents.kind, securityEvents.limit, securityEvents.userId, securityEvents.hour], set: { times: sql`${securityEvents.times} + ${times}` } });
}

export async function countRefusals(db: Database, { limit, now }: { limit: AnyLimit; now: Date }): Promise<number> {
  const [row] = await db
    .select({ times: sql<number>`coalesce(sum(${securityEvents.times}), 0)::int` })
    .from(securityEvents)
    .where(and(eq(securityEvents.kind, "refused"), eq(securityEvents.limit, limit), eq(securityEvents.hour, hourOf(now))));
  return row.times;
}

/** True for exactly one caller for each limit and hour, however many ask at once. */
export async function claimAlert(db: Database, { limit, now }: { limit: AnyLimit; now: Date }): Promise<boolean> {
  const claimed = await db.insert(securityEvents).values({ kind: "alerted", limit, hour: hourOf(now) }).onConflictDoNothing().returning({ id: securityEvents.id });
  return claimed.length > 0;
}

/** Lets the next refusal try again, after an email that didn't go out. */
export async function releaseAlert(db: Database, { limit, now }: { limit: AnyLimit; now: Date }): Promise<void> {
  await db.delete(securityEvents).where(and(eq(securityEvents.kind, "alerted"), eq(securityEvents.limit, limit), eq(securityEvents.hour, hourOf(now))));
}

export async function findUserIdByEmail(db: Database, email: string): Promise<string | null> {
  const [person] = await db.select({ id: users.id }).from(users).where(eq(users.email, email.trim().toLowerCase()));
  return person?.id ?? null;
}

export type RefusalCount = { limit: AnyLimit; times: number; accounts: number; busiest: { hour: Date; times: number } };
export type SecurityReport = { refusals: RefusalCount[]; events: { kind: AccountEventKind; times: number }[] };

/** Counts for the last week, the most frequent first. */
export async function readSecurityReport(db: Database, now: Date): Promise<SecurityReport> {
  const recent = gte(securityEvents.hour, hourOf(daysBefore(now, SECURITY_REPORT_DAYS)));
  const refused = and(eq(securityEvents.kind, "refused"), recent);
  const times = sql<number>`sum(${securityEvents.times})::int`;
  const [totals, hours, events] = await Promise.all([
    db.select({ limit: securityEvents.limit, times, accounts: countDistinct(securityEvents.userId) }).from(securityEvents).where(refused).groupBy(securityEvents.limit).orderBy(desc(times), securityEvents.limit),
    db.selectDistinctOn([securityEvents.limit], { limit: securityEvents.limit, hour: securityEvents.hour, times }).from(securityEvents).where(refused).groupBy(securityEvents.limit, securityEvents.hour).orderBy(securityEvents.limit, desc(times), desc(securityEvents.hour)),
    db.select({ kind: securityEvents.kind, times }).from(securityEvents).where(and(ne(securityEvents.kind, "refused"), ne(securityEvents.kind, "alerted"), recent)).groupBy(securityEvents.kind).orderBy(desc(times), securityEvents.kind),
  ]);
  const busiest = new Map(hours.map(({ limit, ...hour }) => [limit, hour]));
  return {
    refusals: totals.flatMap(({ limit, ...total }) => {
      const hour = busiest.get(limit);
      return limit && hour ? [{ limit, ...total, busiest: hour }] : [];
    }),
    events: events.flatMap(({ kind, times: total }) => (kind === "refused" || kind === "alerted" ? [] : [{ kind, times: total }])),
  };
}

export async function deleteOldSecurityEvents(db: Database, now: Date): Promise<number> {
  const old = lt(securityEvents.hour, daysBefore(now, SECURITY_LOG_DAYS));
  return db.transaction(async (tx) => {
    const [{ rows }] = await tx.select({ rows: count() }).from(securityEvents).where(old);
    if (rows > 0) await tx.delete(securityEvents).where(old);
    return rows;
  });
}

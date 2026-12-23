import { createHmac } from "node:crypto";
import { inArray, lt, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { limitCounts } from "@/lib/db/schema";
import { LIMITS, type LimitAnswer, type LimitName, type LimitSubject } from "@/lib/limits/rules";

/** Expired rows deleted along the way, so the table needs no scheduled job. */
const CLEAN_UP_AT_ONCE = 100;

const MINUTE = 60_000;

export type LimitTry<Name extends LimitName = LimitName> = {
  limit: Name;
  /** Who or what is trying: one value for each subject the limit counts by. */
  who: Record<Exclude<keyof (typeof LIMITS)[Name], "minutes">, string>;
  secret: string;
  now: Date;
};

/**
 * Counts one try and says whether it may go ahead. Counting starts afresh when the window that
 * began with the first try is over; refused tries count too, but don't make the wait longer.
 */
export async function countTry<Name extends LimitName>(db: Database, { limit, who, secret, now }: LimitTry<Name>): Promise<LimitAnswer> {
  const { minutes, ...most } = LIMITS[limit];
  const key = (subject: string, value: string) => createHmac("sha256", secret).update(`limit:${limit}:${subject}:${value}`).digest("base64url");
  const allowed = new Map<string, number>();
  for (const [subject, tries] of Object.entries(most) as [LimitSubject, number][]) {
    const value = (who as Partial<Record<LimitSubject, string>>)[subject];
    if (!value) throw new Error(`The ${limit} limit counts by ${subject}, which is missing`);
    allowed.set(key(subject, subject === "email" ? value.trim().toLowerCase() : value), tries);
  }

  const expired = db.select({ key: limitCounts.key }).from(limitCounts).where(lt(limitCounts.resetsAt, now)).limit(CLEAN_UP_AT_ONCE).for("update", { skipLocked: true });
  await db.delete(limitCounts).where(inArray(limitCounts.key, expired));

  const over = sql`${limitCounts.resetsAt} <= ${now.toISOString()}::timestamptz`;
  const counted = await db
    .insert(limitCounts)
    // Sorted, so two requests that share both keys lock them in the same order.
    .values([...allowed.keys()].sort().map((name) => ({ key: name, tries: 1, resetsAt: new Date(now.getTime() + minutes * MINUTE) })))
    .onConflictDoUpdate({
      target: limitCounts.key,
      set: { tries: sql`case when ${over} then 1 else ${limitCounts.tries} + 1 end`, resetsAt: sql`case when ${over} then excluded.resets_at else ${limitCounts.resetsAt} end` },
    })
    .returning({ key: limitCounts.key, tries: limitCounts.tries, resetsAt: limitCounts.resetsAt });

  const refused = counted.filter((row) => row.tries > (allowed.get(row.key) ?? 0));
  if (refused.length === 0) return { ok: true };
  const freeAt = Math.max(...refused.map((row) => row.resetsAt.getTime()));
  return { ok: false, waitMinutes: Math.max(1, Math.ceil((freeAt - now.getTime()) / MINUTE)) };
}

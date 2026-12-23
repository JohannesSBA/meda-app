import { createHmac } from "node:crypto";
import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { limitCounts } from "@/lib/db/schema";
import { LIMITS, type LimitAnswer, type LimitName, type LimitSubject } from "@/lib/limits/rules";

/** Expired rows deleted along the way, so the table needs no scheduled job. */
const CLEAN_UP_AT_ONCE = 100;

const MINUTE = 60_000;

export type LimitTry<Name extends LimitName = LimitName> = {
  limit: Name;
  /** Who or what is trying: one value for each subject the limit counts by. */
  who: Record<Extract<keyof (typeof LIMITS)[Name], LimitSubject>, string>;
  /** Whether the account belongs to a partner, for the limits with a number of their own for those. */
  isPartner?: boolean;
  /** False inside a caller's transaction, which must not hold locks on other people's rows. */
  cleanUp?: boolean;
  secret: string;
  now: Date;
};

/**
 * Counts one try and says whether it may go ahead. Counting starts afresh when the window that
 * began with the first try is over; refused tries count too, but don't make the wait longer.
 */
export async function countTry<Name extends LimitName>(db: Database, { limit, who, isPartner = false, cleanUp = true, secret, now }: LimitTry<Name>): Promise<LimitAnswer> {
  const { minutes } = LIMITS[limit];
  const allowed = triesByKey({ limit, who, isPartner, secret });

  if (cleanUp) await deleteExpired(db, now);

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

/** Uncounts one try, for one that turned out not to be a guess. */
export async function uncountTry<Name extends LimitName>(db: Database, { limit, who, secret }: Pick<LimitTry<Name>, "limit" | "who" | "secret">): Promise<void> {
  const keys = [...triesByKey({ limit, who, secret }).keys()].sort();
  // One at a time, in the order countTry takes them, so the two can't wait for each other.
  for (const key of keys) {
    const lowered = await db
      .update(limitCounts)
      .set({ tries: sql`${limitCounts.tries} - 1` })
      .where(and(eq(limitCounts.key, key), gt(limitCounts.tries, 1)))
      .returning({ key: limitCounts.key });
    // The only try: with it gone there is nothing to count.
    if (lowered.length === 0) await db.delete(limitCounts).where(and(eq(limitCounts.key, key), eq(limitCounts.tries, 1)));
  }
}

/** The stored key of each subject the limit counts by, with how many tries it gets. */
function triesByKey<Name extends LimitName>({ limit, who, isPartner = false, secret }: Pick<LimitTry<Name>, "limit" | "who" | "isPartner" | "secret">): Map<string, number> {
  const { partner, ...rule }: { minutes: number; partner?: number } & Partial<Record<LimitSubject, number>> = LIMITS[limit];
  const allowed = new Map<string, number>();
  for (const [subject, tries] of Object.entries(rule)) {
    if (subject === "minutes") continue;
    const value = (who as Partial<Record<string, string>>)[subject];
    if (!value) throw new Error(`The ${limit} limit counts by ${subject}, which is missing`);
    const name = subject === "email" ? value.trim().toLowerCase() : value;
    const key = createHmac("sha256", secret).update(`limit:${limit}:${subject}:${name}`).digest("base64url");
    allowed.set(key, isPartner && partner !== undefined && subject.startsWith("account") ? partner : tries);
  }
  return allowed;
}

async function deleteExpired(db: Database, now: Date): Promise<void> {
  const expired = db.select({ key: limitCounts.key }).from(limitCounts).where(lt(limitCounts.resetsAt, now)).limit(CLEAN_UP_AT_ONCE).for("update", { skipLocked: true });
  await db.delete(limitCounts).where(inArray(limitCounts.key, expired));
}

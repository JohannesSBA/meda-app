import { createHmac } from "node:crypto";
import { inArray, lt, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { authAttempts } from "@/lib/db/schema";

/**
 * How many tries each kind gets before Meda says to wait. The limit per email stops guessing at one
 * account. The one per network address stops trying many accounts, and is high because in Ethiopia
 * many phones share one address.
 */
const LIMITS = {
  signIn: { perEmail: 10, perAddress: 100, minutes: 15 },
  signUp: { perEmail: 5, perAddress: 50, minutes: 60 },
  /** Typing an emailed code. Each code also stops working after three wrong tries. */
  useCode: { perEmail: 15, perAddress: 100, minutes: 15 },
  /** Asking for a code, which sends an email. */
  sendCode: { perEmail: 5, perAddress: 50, minutes: 15 },
  /** Typing the current password in Settings. */
  confirmPassword: { perEmail: 10, perAddress: 100, minutes: 15 },
} as const;

export type AttemptKind = keyof typeof LIMITS;

/** Expired rows deleted along the way, so the table needs no scheduled job. */
const CLEAN_UP_AT_ONCE = 100;

/**
 * Counts one try and says whether it may go ahead. Counting starts afresh when the window that
 * began with the first try is over; refused tries count too, but don't make the wait longer.
 */
export async function countAttempt(
  db: Database,
  { kind, email, address, secret, now }: { kind: AttemptKind; email: string; address: string; secret: string; now: Date },
): Promise<boolean> {
  const { perEmail, perAddress, minutes } = LIMITS[kind];
  const key = (part: string) => createHmac("sha256", secret).update(`attempt:${kind}:${part}`).digest("base64url");
  const limits = new Map([
    [key(`email:${email.trim().toLowerCase()}`), perEmail],
    [key(`address:${address}`), perAddress],
  ]);

  const expired = db.select({ key: authAttempts.key }).from(authAttempts).where(lt(authAttempts.resetsAt, now)).limit(CLEAN_UP_AT_ONCE).for("update", { skipLocked: true });
  await db.delete(authAttempts).where(inArray(authAttempts.key, expired));

  const over = sql`${authAttempts.resetsAt} <= ${now.toISOString()}::timestamptz`;
  const counted = await db
    .insert(authAttempts)
    // Sorted, so two requests that share both keys lock them in the same order.
    .values([...limits.keys()].sort().map((name) => ({ key: name, attempts: 1, resetsAt: new Date(now.getTime() + minutes * 60_000) })))
    .onConflictDoUpdate({
      target: authAttempts.key,
      set: { attempts: sql`case when ${over} then 1 else ${authAttempts.attempts} + 1 end`, resetsAt: sql`case when ${over} then excluded.resets_at else ${authAttempts.resetsAt} end` },
    })
    .returning({ key: authAttempts.key, attempts: authAttempts.attempts });
  return counted.every((row) => row.attempts <= (limits.get(row.key) ?? 0));
}

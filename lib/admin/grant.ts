import { eq, or } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { sessions, twoFactors, users } from "@/lib/db/schema";
import { saveSecurityEvent } from "@/lib/security-log/queries";

/**
 * Makes the account with this email an admin, or takes that away. Only `npm run admin` calls it,
 * from a shell that holds the database's address: no page or action can.
 */
export async function setAdmin(
  db: Database,
  { email, admin, now }: { email: string; admin: boolean; now: Date },
): Promise<{ ok: true } | { ok: false; reason: "no-account" | "unconfirmed" }> {
  return db.transaction(async (tx) => {
    const [account] = await tx.select().from(users).where(eq(users.email, email.trim().toLowerCase())).for("update");
    if (!account) return { ok: false, reason: "no-account" };
    // Anyone can sign up with someone else's address; only its owner can confirm it.
    if (admin && !account.emailVerified) return { ok: false, reason: "unconfirmed" };
    await tx.update(users).set({ role: admin ? "admin" : "user", updatedAt: now }).where(eq(users.id, account.id));
    return { ok: true };
  });
}

/**
 * Turns the second step off for someone who lost both their phone and their backup codes, and signs
 * them out everywhere (MED-44). Their password alone signs them in again; an admin then has to set
 * the second step up before the admin pages open. Only `npm run admin` calls this, after whoever
 * runs it made sure who is asking.
 */
export async function resetSecondStep(db: Database, { email, now }: { email: string; now: Date }): Promise<{ ok: true } | { ok: false; reason: "no-account" }> {
  return db.transaction(async (tx) => {
    const [account] = await tx.update(users).set({ twoFactorEnabled: false, updatedAt: now }).where(eq(users.email, email.trim().toLowerCase())).returning({ id: users.id });
    if (!account) return { ok: false, reason: "no-account" };
    await tx.delete(twoFactors).where(eq(twoFactors.userId, account.id));
    await saveSecurityEvent(tx, { kind: "second-step-reset", userId: account.id, now });
    await tx.delete(sessions).where(or(eq(sessions.userId, account.id), eq(sessions.impersonatedBy, account.id)));
    return { ok: true };
  });
}

import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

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

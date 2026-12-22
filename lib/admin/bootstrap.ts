import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { adminIdentityBootstrap, userProfiles } from "@/lib/db/schema";

/** Operator-only one-time cutover. Never called by a request, sign-in, or deployment hook. */
export async function bootstrapAdminIdentity(db: Database, userIds: ReadonlySet<string>, now: Date): Promise<boolean> {
  if (userIds.size === 0 || [...userIds].some((id) => !id.trim())) throw new Error("Bootstrap requires nonempty legacy admin ids");
  return db.transaction(async (tx) => {
    const started = await tx.insert(adminIdentityBootstrap).values({ key: "database-admin-identity", completedAt: now }).onConflictDoNothing().returning();
    if (started.length === 0) return false;
    for (const userId of [...userIds].sort()) {
      await tx.insert(userProfiles).values({ userId, name: userId, isAdmin: true, createdAt: now, updatedAt: now })
        .onConflictDoUpdate({ target: userProfiles.userId, set: { isAdmin: true, updatedAt: now } });
    }
    return true;
  });
}

/** Trusted operator recovery only: no route or Server Action exposes this operation. */
export async function setAdminAccess(db: Database, userId: string, isAdmin: boolean, now: Date): Promise<void> {
  const rows = await db.update(userProfiles).set({ isAdmin, updatedAt: now }).where(eq(userProfiles.userId, userId)).returning({ id: userProfiles.userId });
  if (rows.length === 0) throw new Error("Admin access changes require an existing profile");
}

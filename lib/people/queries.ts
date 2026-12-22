import { eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

/** The names of the given people, by id. Deleted accounts are missing from the map. */
export async function namesFor(db: Database, userIds: readonly string[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ userId: users.id, name: users.name })
    .from(users)
    .where(inArray(users.id, ids));
  return new Map(rows.map((row) => [row.userId, row.name]));
}

/** Names and emails of the given people, for telling them about an event. Deleted accounts are left out. */
export async function contactsFor(db: Database, userIds: readonly string[]): Promise<{ userId: string; name: string; email: string }[]> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return [];
  return db
    .select({ userId: users.id, name: users.name, email: users.email })
    .from(users)
    .where(inArray(users.id, ids));
}

/** Whether there is an account with this id. */
export async function isPersonKnown(db: Database, userId: string): Promise<boolean> {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
  return Boolean(row);
}

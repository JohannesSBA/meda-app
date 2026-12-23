import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, organizationContacts, users } from "@/lib/db/schema";

/** The name of whoever a booking is for, or null: join `users` on its user and `organizationContacts` on its contact. */
export const guestNameSql = sql<string | null>`coalesce(${organizationContacts.name}, ${users.name})`;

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

/** How many events `userId` was checked in at as a guest. */
export async function countEventsAttended(db: Database, userId: string): Promise<number> {
  return db.$count(bookings, and(eq(bookings.userId, userId), isNotNull(bookings.checkedInAt)));
}

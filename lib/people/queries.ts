import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, organizationContacts, userProfiles } from "@/lib/db/schema";

/**
 * Records the name `userId` goes by, so others can see it (lib/db/schema.ts, userProfiles).
 * Call it whenever someone acts in a way others will see: hosting, booking, joining a group,
 * renaming themselves. A blank name is ignored rather than stored. Pass `email` when booking, so
 * hosts' changes and cancellations can reach them.
 */
export async function rememberPerson(
  db: Database,
  { userId, name, email, now }: { userId: string; name: string; email?: string; now: Date },
): Promise<void> {
  if (!userId) throw new Error("rememberPerson needs the person's id");
  const trimmed = name.trim();
  if (!trimmed) return;
  const address = email?.trim() || null;
  await db
    .insert(userProfiles)
    .values({ userId, name: trimmed, email: address, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: userProfiles.userId,
      // An action without an email (renaming, say) keeps the one already known.
      set: { name: trimmed, email: sql`coalesce(${address}, ${userProfiles.email})`, updatedAt: now },
      // Skip the write when nothing changed, so calling this on every action stays cheap.
      setWhere: sql`${userProfiles.name} is distinct from ${trimmed} or (${address}::text is not null and ${userProfiles.email} is distinct from ${address})`,
    });
}

/** The name of whoever a booking is for, or null: join `userProfiles` on its user and `organizationContacts` on its contact. */
export const guestNameSql = sql<string | null>`coalesce(${organizationContacts.name}, ${userProfiles.name})`;

/** The names of the given people, by id. People Meda hasn't seen yet are missing from the map. */
export async function namesFor(db: Database, userIds: readonly string[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ userId: userProfiles.userId, name: userProfiles.name })
    .from(userProfiles)
    .where(inArray(userProfiles.userId, ids));
  return new Map(rows.map((row) => [row.userId, row.name]));
}

/** Names and emails of the given people, for telling them about an event. Unknown people are left out. */
export async function contactsFor(db: Database, userIds: readonly string[]): Promise<{ userId: string; name: string; email: string | null }[]> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return [];
  return db
    .select({ userId: userProfiles.userId, name: userProfiles.name, email: userProfiles.email })
    .from(userProfiles)
    .where(inArray(userProfiles.userId, ids));
}

/** How many events `userId` was checked in at as a guest. */
export async function countEventsAttended(db: Database, userId: string): Promise<number> {
  return db.$count(bookings, and(eq(bookings.userId, userId), isNotNull(bookings.checkedInAt)));
}

import { inArray, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { userProfiles } from "@/lib/db/schema";

/**
 * Records the name `userId` goes by, so others can see it (lib/db/schema.ts, userProfiles).
 * Call it whenever someone acts in a way others will see: hosting, booking, joining a group,
 * renaming themselves. A blank name is ignored rather than stored.
 */
export async function rememberPerson(
  db: Database,
  { userId, name, now }: { userId: string; name: string; now: Date },
): Promise<void> {
  if (!userId) throw new Error("rememberPerson needs the person's id");
  const trimmed = name.trim();
  if (!trimmed) return;
  await db
    .insert(userProfiles)
    .values({ userId, name: trimmed, updatedAt: now })
    .onConflictDoUpdate({
      target: userProfiles.userId,
      set: { name: trimmed, updatedAt: now },
      // Skip the write when nothing changed, so calling this on every action stays cheap.
      setWhere: sql`${userProfiles.name} is distinct from ${trimmed}`,
    });
}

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

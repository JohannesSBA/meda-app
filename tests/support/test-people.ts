import { sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

type TestPerson = typeof users.$inferInsert;

/** An account for tests. The id doubles as the name and the start of the email unless given. */
export function person(id: string, name = id, email = `${id}@example.com`): TestPerson {
  return { id, name, email, emailVerified: true };
}

/** Adds accounts, by id when only their existence matters. Someone already there gets the new name and email. */
export async function addPeople(db: Database, ...people: (string | TestPerson)[]): Promise<void> {
  await db
    .insert(users)
    .values(people.map((entry) => (typeof entry === "string" ? person(entry) : entry)))
    .onConflictDoUpdate({
      target: users.id,
      set: { name: sql`excluded.name`, email: sql`excluded.email`, role: sql`excluded.role`, createdAt: sql`excluded.created_at` },
    });
}

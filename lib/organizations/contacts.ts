import { sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { organizationContacts, type OrganizationContactRow } from "@/lib/db/schema";

/** A partner's own guests (MED-34). */

export type ContactInput = Pick<OrganizationContactRow, "name" | "phone" | "email" | "notes">;

/**
 * Saves a guest of the partner and returns who they're saved as. A phone number it already has is
 * the same guest: what the partner knew stays, and only blanks are filled in.
 */
export async function saveContact(db: Database, { organizationId, contact, now }: { organizationId: string; contact: ContactInput; now: Date }): Promise<Pick<OrganizationContactRow, "id" | "name">> {
  const [row] = await db
    .insert(organizationContacts)
    .values({ ...contact, organizationId, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [organizationContacts.organizationId, organizationContacts.phone],
      set: {
        email: sql`coalesce(${organizationContacts.email}, excluded.email)`,
        notes: sql`coalesce(${organizationContacts.notes}, excluded.notes)`,
        updatedAt: now,
      },
    })
    .returning({ id: organizationContacts.id, name: organizationContacts.name });
  return row;
}

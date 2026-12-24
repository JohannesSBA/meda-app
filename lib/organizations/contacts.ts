import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { CONTACT_PHONE_UNIQUE_INDEX, organizationContacts, type OrganizationContactRow } from "@/lib/db/schema";
import { isUniqueViolation } from "@/lib/db/errors";
import { lockWorkspace } from "@/lib/organizations/queries";
import { may } from "@/lib/organizations/rules";
import { isUuid } from "@/lib/uuid";

/** A partner's own guests (MED-34), whose details its team can correct or erase (MED-36). */

export type ContactInput = { name: string } & Pick<OrganizationContactRow, "phone" | "email" | "notes">;

/**
 * Saves a guest of the partner and returns who they're saved as. A phone number it already has is
 * the same guest: what the partner knew stays, and only blanks are filled in.
 */
export async function saveContact(db: Database, { organizationId, contact, now }: { organizationId: string; contact: ContactInput; now: Date }): Promise<{ id: string; name: string }> {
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
    // Never null here: an erased guest has no phone number, so nothing can match them.
    .returning({ id: organizationContacts.id, name: sql<string>`${organizationContacts.name}` });
  return row;
}

/** `gone`: not this partner's guest, or their details were erased. */
export type ContactChangeResult = { ok: true } | { ok: false; reason: "not-partner" | "not-allowed" | "gone" };
type ContactChange = { contactId: string; actorId: string; now: Date };

/** Changes one of the actor's partner's guests, unless their details were erased. Works while the partner is paused. */
async function changeContact(db: Database, { contactId, actorId, now }: ContactChange, details: Pick<OrganizationContactRow, "name" | "phone" | "email" | "notes">): Promise<ContactChangeResult> {
  return db.transaction(async (tx) => {
    const workspace = await lockWorkspace(tx, actorId);
    if (!workspace) return { ok: false, reason: "not-partner" };
    if (!may(workspace, "takeBookings")) return { ok: false, reason: "not-allowed" };
    if (!isUuid(contactId)) return { ok: false, reason: "gone" };
    const changed = await tx
      .update(organizationContacts)
      .set({ ...details, updatedAt: now })
      .where(and(eq(organizationContacts.id, contactId), eq(organizationContacts.organizationId, workspace.organizationId), isNotNull(organizationContacts.name)))
      .returning({ id: organizationContacts.id });
    return changed.length > 0 ? { ok: true } : { ok: false, reason: "gone" };
  });
}

export type EditContactResult = ContactChangeResult | { ok: false; reason: "phone-taken" };

/** Corrects what the partner saved about a guest. A phone number that is already another guest's is refused. */
export async function editContact(db: Database, { contact, ...request }: ContactChange & { contact: ContactInput }): Promise<EditContactResult> {
  try {
    return await changeContact(db, request, contact);
  } catch (error) {
    if (isUniqueViolation(error, CONTACT_PHONE_UNIQUE_INDEX)) return { ok: false, reason: "phone-taken" };
    throw error;
  }
}

/** Erases who a guest was, when they ask. Their bookings and payments stay, counted under no name. */
export async function eraseContact(db: Database, request: ContactChange): Promise<ContactChangeResult> {
  return changeContact(db, request, { name: null, phone: null, email: null, notes: null });
}

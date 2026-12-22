import type { Database } from "@/lib/db/client";
import type { EventActor } from "@/lib/events/rules";
import { findMembership } from "@/lib/organizations/queries";

/** The actor for `runsEvent`. Reads the membership every time, so someone removed from a partner loses its events at once. */
export async function loadEventActor(db: Database, userId: string): Promise<EventActor> {
  if (!userId) throw new Error("loadEventActor needs the person's id");
  return { userId, organizationId: (await findMembership(db, userId))?.organizationId ?? null };
}

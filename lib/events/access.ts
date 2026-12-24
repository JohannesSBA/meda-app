import type { Database } from "@/lib/db/client";
import type { EventActor } from "@/lib/events/rules";
import { findMembership, lockWorkspace } from "@/lib/organizations/queries";
import type { Access } from "@/lib/organizations/rules";

function toActor(userId: string, member: (Access & { organizationId: string }) | null): EventActor {
  return { userId, organizationId: member?.organizationId ?? null, access: member };
}

/** The actor for `runsEvent`. Reads the membership every time, so someone removed from a partner, or given another role, loses its events at once. */
export async function loadEventActor(db: Database, userId: string): Promise<EventActor> {
  if (!userId) throw new Error("loadEventActor needs the person's id");
  return toActor(userId, await findMembership(db, userId));
}

/**
 * The same, for a change to an event: holds the partner's row until the transaction ends, so nobody
 * can be removed from it halfway through their own change. Call it before locking the event.
 */
export async function lockEventActor(tx: Database, userId: string): Promise<EventActor> {
  if (!userId) throw new Error("lockEventActor needs the person's id");
  return toActor(userId, await lockWorkspace(tx, userId));
}

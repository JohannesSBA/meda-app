import { and, eq } from "drizzle-orm";
import { lockPartnerEvent } from "@/lib/bookings/partner-event";
import type { Database } from "@/lib/db/client";
import { eventNotes, events, users, type EventNoteRow } from "@/lib/db/schema";

/** What a partner's team wants to remember about an event (MED-57). Only its owner and staff ever see it. */

export type EventNote = Pick<EventNoteRow, "body" | "updatedAt"> & { /** Null once their account is deleted. */ by: string | null };

export async function findEventNote(db: Database, { organizationId, eventId }: { organizationId: string; eventId: string }): Promise<EventNote | null> {
  const [note] = await db
    .select({ body: eventNotes.body, updatedAt: eventNotes.updatedAt, by: users.name })
    .from(eventNotes)
    .innerJoin(events, eq(events.id, eventNotes.eventId))
    .leftJoin(users, eq(users.id, eventNotes.updatedBy))
    .where(and(eq(eventNotes.eventId, eventId), eq(events.organizationId, organizationId)));
  return note ?? null;
}

export type NoteInput = {
  eventId: string;
  actorId: string;
  /** From `parseEventNote`. Empty removes the note. */
  body: string;
  /** When the note the person started from was saved, or null when there was none. */
  seen: Date | null;
  now: Date;
};

export type SaveNoteResult = { ok: true } | { ok: false; reason: "not-yours" } | { ok: false; reason: "changed"; current: Pick<EventNoteRow, "body" | "updatedAt"> | null };

/** Saves the note, unless a colleague changed it since this person opened it. Works on past and cancelled events, and while the partner is paused. */
export async function saveEventNote(db: Database, { eventId, actorId, body, seen, now }: NoteInput): Promise<SaveNoteResult> {
  return db.transaction(async (tx) => {
    // The event's lock keeps a second save out until this one is done.
    if (!(await lockPartnerEvent(tx, { eventId, actorId }))) return { ok: false, reason: "not-yours" };
    const [current = null] = await tx.select({ body: eventNotes.body, updatedAt: eventNotes.updatedAt }).from(eventNotes).where(eq(eventNotes.eventId, eventId));
    if (current?.updatedAt.getTime() !== seen?.getTime()) return { ok: false, reason: "changed", current };
    if (body === "") {
      await tx.delete(eventNotes).where(eq(eventNotes.eventId, eventId));
      return { ok: true };
    }
    const saved = { body, updatedBy: actorId, updatedAt: now };
    await tx.insert(eventNotes).values({ eventId, ...saved }).onConflictDoUpdate({ target: eventNotes.eventId, set: saved });
    return { ok: true };
  });
}

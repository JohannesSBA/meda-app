import { and, asc, eq, gt, isNull, lt, notInArray, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";
import { events, eventSeries, organizationSpaces, spaceClosures, SPACE_NAME_UNIQUE_INDEX, type OrganizationRow, type OrganizationSpaceRow } from "@/lib/db/schema";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import type { NewEventField } from "@/lib/events/new-event";
import { finishedSql } from "@/lib/events/queries";
import { formatShortDate, formatTime, formatTimeRange } from "@/lib/format";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { lockOwned } from "@/lib/organizations/queries";
import { slotName } from "@/lib/pitch-booking-copy";
import { isUuid } from "@/lib/uuid";
import { closureSlot, findClashes, slotEnd, SPACE_LIMITS, type Clash, type Slot } from "@/lib/organizations/space-rules";

/**
 * A partner's pitches and rooms (MED-58), and the rule that one never holds two events at once.
 *
 * Changing the list locks the partner for itself, so nobody is placing an event meanwhile. Whatever places
 * an event shares that lock, then calls `checkSpaceFree`, which holds the pitch until the transaction ends.
 */

/** In use first, then by name. */
export async function listSpaces(db: Database, organizationId: string): Promise<OrganizationSpaceRow[]> {
  return db
    .select()
    .from(organizationSpaces)
    .where(eq(organizationSpaces.organizationId, organizationId))
    .orderBy(sql`${organizationSpaces.retiredAt} is not null`, asc(organizationSpaces.name), asc(organizationSpaces.id));
}

type SpaceRefusal = "not-owner" | "name-used" | "too-many" | "gone";
export type SpaceChange = { ok: true } | { ok: false; reason: SpaceRefusal } | { ok: false; reason: "in-use"; /** Events still to come there. */ upcoming: number };

/** Runs a change to the list of the partner `ownerId` owns, and answers for a name the list already has. */
export async function changeList<Result>(db: Database, ownerId: string, change: (tx: Database, organization: OrganizationRow) => Promise<Result>): Promise<Result | SpaceChange> {
  try {
    return await db.transaction(async (tx) => {
      const organization = await lockOwned(tx, ownerId);
      return organization ? change(tx, organization) : { ok: false, reason: "not-owner" };
    });
  } catch (error) {
    if (isUniqueViolation(error, SPACE_NAME_UNIQUE_INDEX)) return { ok: false, reason: "name-used" };
    throw error;
  }
}

export async function updateSpace(tx: Database, { organizationId, spaceId, values }: { organizationId: string; spaceId: string; values: Partial<OrganizationSpaceRow> }): Promise<SpaceChange> {
  const updated = await tx
    .update(organizationSpaces)
    .set(values)
    .where(and(eq(organizationSpaces.id, spaceId), eq(organizationSpaces.organizationId, organizationId)))
    .returning({ id: organizationSpaces.id });
  return updated.length > 0 ? { ok: true } : { ok: false, reason: "gone" };
}

/** Adds a pitch inside `changeList`, unless the partner has as many as it can. */
export async function insertSpace(tx: Database, values: Pick<OrganizationSpaceRow, "organizationId" | "name"> & Partial<OrganizationSpaceRow>): Promise<{ ok: true; id: string } | { ok: false; reason: "too-many" }> {
  if ((await listSpaces(tx, values.organizationId)).length >= SPACE_LIMITS.count) return { ok: false, reason: "too-many" };
  const [{ id }] = await tx.insert(organizationSpaces).values(values).returning({ id: organizationSpaces.id });
  return { ok: true, id };
}

export async function addSpace(db: Database, { ownerId, name }: { ownerId: string; name: string }): Promise<SpaceChange> {
  return changeList<SpaceChange>(db, ownerId, async (tx, { id: organizationId }) => {
    const added = await insertSpace(tx, { organizationId, name });
    return added.ok ? { ok: true } : added;
  });
}

export type OneSpace = { ownerId: string; spaceId: string };

/** Changes one pitch of the partner `ownerId` owns. `change` still has to look for the pitch among the partner's own. */
export function changeSpace<Result = SpaceChange>(db: Database, { ownerId, spaceId }: OneSpace, change: (tx: Database, organizationId: string) => Promise<Result | SpaceChange>): Promise<Result | SpaceChange> {
  return changeList<Result | SpaceChange>(db, ownerId, async (tx, { id }) => (isUuid(spaceId) ? change(tx, id) : { ok: false, reason: "gone" }));
}

export async function renameSpace(db: Database, { ownerId, spaceId, name }: OneSpace & { name: string }): Promise<SpaceChange> {
  return changeSpace(db, { ownerId, spaceId }, (tx, organizationId) => updateSpace(tx, { organizationId, spaceId, values: { name } }));
}

/** Takes a pitch out of use once nothing is coming up on it. Past events keep it, and series that had it go on without one. */
export async function retireSpace(db: Database, { ownerId, spaceId, now }: OneSpace & { now: Date }): Promise<SpaceChange> {
  return changeSpace(db, { ownerId, spaceId }, async (tx, organizationId) => {
    const upcoming = await tx.$count(events, and(eq(events.spaceId, spaceId), eq(events.organizationId, organizationId), isNull(events.cancelledAt), sql`not ${finishedSql(now)}`));
    if (upcoming > 0) return { ok: false, reason: "in-use", upcoming };
    await tx.update(eventSeries).set({ spaceId: null }).where(and(eq(eventSeries.spaceId, spaceId), eq(eventSeries.organizationId, organizationId)));
    return updateSpace(tx, { organizationId, spaceId, values: { retiredAt: now } });
  });
}

export async function restoreSpace(db: Database, { ownerId, spaceId }: OneSpace): Promise<SpaceChange> {
  return changeSpace(db, { ownerId, spaceId }, (tx, organizationId) => updateSpace(tx, { organizationId, spaceId, values: { retiredAt: null } }));
}

/** Which of `slots` can't go on the pitch, because of an event or a closure, leaving out `exceptEventIds`. Cancelled events are never in the way. */
export async function listClashes(db: Database, { spaceId, slots, exceptEventIds = [] }: { spaceId: string; slots: readonly Slot[]; exceptEventIds?: string[] }): Promise<Clash[]> {
  if (slots.length === 0) return [];
  const from = new Date(Math.min(...slots.map(({ startsAt }) => startsAt.getTime())));
  const to = new Date(Math.max(...slots.map(slotEnd)));
  const placed = await db
    .select({ title: events.title, isRental: events.isRental, startsAt: events.startsAt, durationMinutes: events.durationMinutes })
    .from(events)
    .where(and(eq(events.spaceId, spaceId), isNull(events.cancelledAt), lt(events.startsAt, to), sql`not ${finishedSql(from)}`, exceptEventIds.length > 0 ? notInArray(events.id, exceptEventIds) : undefined))
    .orderBy(asc(events.startsAt), asc(events.id));
  const closures = await db
    .select()
    .from(spaceClosures)
    .where(and(eq(spaceClosures.spaceId, spaceId), lt(spaceClosures.startsAt, to), gt(spaceClosures.endsAt, from)))
    .orderBy(asc(spaceClosures.startsAt));
  return findClashes(slots, [...placed, ...closures.map(closureSlot)]);
}

/**
 * Checks, inside the caller's transaction, that the pitch is the partner's, in use and free for every slot,
 * and holds it until the transaction ends. Call it after every other lock and before writing the events.
 * Returns null when it is free or there is no pitch, or the form error to show.
 */
export async function checkSpaceFree(
  tx: Database,
  { organizationId, spaceId, slots, exceptEventIds, locale = DEFAULT_LOCALE }: { organizationId: string | null; spaceId: string | null | undefined; slots: readonly Slot[]; exceptEventIds?: string[]; locale?: Locale },
): Promise<Partial<Record<NewEventField, string>> | null> {
  if (!spaceId) return null;
  const say = EVENT_FORM_COPY[locale].errors;
  const [space] = organizationId
    ? await tx.select().from(organizationSpaces).where(and(eq(organizationSpaces.id, spaceId), eq(organizationSpaces.organizationId, organizationId))).for("update")
    : [];
  if (!space || space.retiredAt) return { spaceId: say.spaceGone };
  const [clash] = await listClashes(tx, { spaceId, slots, exceptEventIds });
  if (!clash) return null;
  const startsAt = clash.with.startsAt.toISOString();
  if (clash.with.isClosure) {
    const endsAt = new Date(slotEnd(clash.with)).toISOString();
    return { spaceId: say.spaceClosed(space.name, `${formatShortDate(endsAt, locale)}, ${formatTime(endsAt, locale)}`, clash.with.title) };
  }
  return { spaceId: say.spaceTaken(space.name, `${formatShortDate(startsAt, locale)}, ${formatTimeRange(startsAt, clash.with.durationMinutes, locale)}`, slotName(clash.with, locale)) };
}

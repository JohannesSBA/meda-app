import { and, asc, desc, eq, gt, inArray, lt } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { events, organizations, organizationSpaces, spaceClosures, spaceHours, type OrganizationSpaceRow, type SpaceClosureRow, type SpaceHoursRow } from "@/lib/db/schema";
import { closureSlot, type Slot } from "@/lib/organizations/space-rules";
import type { ClosureInput, DayHours, SpaceSetup, VenuePlace } from "@/lib/organizations/space-setup-rules";
import { changeList, changeSpace, insertSpace, listClashes, updateSpace, type OneSpace, type SpaceChange } from "@/lib/organizations/spaces";
import { lockOwned } from "@/lib/organizations/queries";
import { isUuid } from "@/lib/uuid";

/** Where a partner's venue is, and each pitch's hourly rate, opening hours and closures (MED-60). Only the owner changes them. */

/** Opening hours by pitch, Monday first. */
export async function listSpaceHours(db: Database, spaceIds: readonly string[]): Promise<Map<string, SpaceHoursRow[]>> {
  const rows = spaceIds.length > 0 ? await db.select().from(spaceHours).where(inArray(spaceHours.spaceId, [...spaceIds])).orderBy(asc(spaceHours.weekday)) : [];
  return Map.groupBy(rows, (row) => row.spaceId);
}

/** Closures of these pitches that touch the time from `from` to `to`. */
export async function listClosuresBetween(db: Database, { spaceIds, from, to }: { spaceIds: readonly string[]; from: Date; to: Date }): Promise<SpaceClosureRow[]> {
  if (spaceIds.length === 0) return [];
  return db
    .select()
    .from(spaceClosures)
    .where(and(inArray(spaceClosures.spaceId, [...spaceIds]), lt(spaceClosures.startsAt, to), gt(spaceClosures.endsAt, from)))
    .orderBy(asc(spaceClosures.startsAt));
}

export type SpaceDetails = { space: OrganizationSpaceRow; hours: SpaceHoursRow[]; /** Those not over yet, soonest first. */ closures: SpaceClosureRow[] };

/** One of the partner's pitches with its hours and the closures still ahead, or null when it isn't theirs. */
export async function findSpaceDetails(db: Database, { organizationId, spaceId, now }: { organizationId: string; spaceId: string; now: Date }): Promise<SpaceDetails | null> {
  if (!isUuid(spaceId)) return null;
  const [space] = await db.select().from(organizationSpaces).where(and(eq(organizationSpaces.id, spaceId), eq(organizationSpaces.organizationId, organizationId)));
  if (!space) return null;
  const [hours, closures] = await Promise.all([
    listSpaceHours(db, [spaceId]),
    db.select().from(spaceClosures).where(and(eq(spaceClosures.spaceId, spaceId), gt(spaceClosures.endsAt, now))).orderBy(asc(spaceClosures.startsAt)),
  ]);
  return { space, hours: hours.get(spaceId) ?? [], closures };
}

async function replaceHours(tx: Database, spaceId: string, hours: readonly DayHours[]): Promise<void> {
  await tx.delete(spaceHours).where(eq(spaceHours.spaceId, spaceId));
  if (hours.length > 0) await tx.insert(spaceHours).values(hours.map(({ weekday, opensMinute, closesMinute }) => ({ spaceId, weekday, opensMinute, closesMinute })));
}

/** Replaces the pitch's hourly rate and all its opening hours. What is already booked outside them stays. */
export async function saveSpaceSetup(db: Database, { ownerId, spaceId, setup }: OneSpace & { setup: SpaceSetup }): Promise<SpaceChange> {
  return changeSpace(db, { ownerId, spaceId }, async (tx, organizationId) => {
    const saved = await updateSpace(tx, { organizationId, spaceId, values: { hourlyRateSantim: setup.hourlyRateSantim } });
    if (saved.ok) await replaceHours(tx, spaceId, setup.hours);
    return saved;
  });
}

/** A new pitch, or one the partner has, with its name, rate and hours saved together or not at all (MED-77). */
export async function saveWholeSpace(db: Database, { ownerId, spaceId, name, setup }: { ownerId: string; /** Null for a new one. */ spaceId: string | null; name: string; setup: SpaceSetup }): Promise<SpaceChange> {
  const values = { name, hourlyRateSantim: setup.hourlyRateSantim };
  if (spaceId === null) {
    return changeList<SpaceChange>(db, ownerId, async (tx, { id: organizationId }) => {
      const added = await insertSpace(tx, { organizationId, ...values });
      if (!added.ok) return added;
      await replaceHours(tx, added.id, setup.hours);
      return { ok: true };
    });
  }
  return changeSpace(db, { ownerId, spaceId }, async (tx, organizationId) => {
    const saved = await updateSpace(tx, { organizationId, spaceId, values });
    if (saved.ok) await replaceHours(tx, spaceId, setup.hours);
    return saved;
  });
}

/** A new pitch with the rate and hours of one the partner has (MED-77). */
export async function addSpaceLike(db: Database, { ownerId, spaceId, name }: OneSpace & { name: string }): Promise<SpaceChange> {
  return changeSpace(db, { ownerId, spaceId }, async (tx, organizationId) => {
    const [source] = await tx.select({ hourlyRateSantim: organizationSpaces.hourlyRateSantim }).from(organizationSpaces).where(and(eq(organizationSpaces.id, spaceId), eq(organizationSpaces.organizationId, organizationId)));
    if (!source) return { ok: false, reason: "gone" };
    const added = await insertSpace(tx, { organizationId, name, ...source });
    if (!added.ok) return added;
    const hours = (await listSpaceHours(tx, [spaceId])).get(spaceId) ?? [];
    await replaceHours(tx, added.id, hours);
    return { ok: true };
  });
}

export type ClosureChange = SpaceChange | { ok: false; reason: "taken"; /** The first event or closure in the way. */ by: Slot };

async function isOwnSpace(tx: Database, { organizationId, spaceId }: { organizationId: string; spaceId: string }): Promise<boolean> {
  return (await tx.$count(organizationSpaces, and(eq(organizationSpaces.id, spaceId), eq(organizationSpaces.organizationId, organizationId)))) > 0;
}

/** Closes the pitch for a while, unless something is on it then. The lock on the partner keeps new events off it meanwhile. */
export async function addClosure(db: Database, { ownerId, spaceId, closure }: OneSpace & { closure: ClosureInput }): Promise<ClosureChange> {
  return changeSpace<ClosureChange>(db, { ownerId, spaceId }, async (tx, organizationId) => {
    if (!(await isOwnSpace(tx, { organizationId, spaceId }))) return { ok: false, reason: "gone" };
    const [clash] = await listClashes(tx, { spaceId, slots: [closureSlot(closure)] });
    if (clash) return { ok: false, reason: "taken", by: clash.with };
    await tx.insert(spaceClosures).values({ spaceId, ...closure });
    return { ok: true };
  });
}

/** Opens the pitch again. One that is already gone counts as done. */
export async function removeClosure(db: Database, { ownerId, spaceId, closureId }: OneSpace & { closureId: string }): Promise<SpaceChange> {
  return changeSpace(db, { ownerId, spaceId }, async (tx, organizationId) => {
    if (!isUuid(closureId) || !(await isOwnSpace(tx, { organizationId, spaceId }))) return { ok: false, reason: "gone" };
    await tx.delete(spaceClosures).where(and(eq(spaceClosures.id, closureId), eq(spaceClosures.spaceId, spaceId)));
    return { ok: true };
  });
}

export type KnownPlace = VenuePlace & { /** False when it's only where their latest event was. */ isSaved: boolean };

/** Where the venue is: what the owner saved, or else a suggestion from the partner's latest event. Null without either. */
export async function findVenuePlace(db: Database, organizationId: string): Promise<KnownPlace | null> {
  const [saved] = await db.select({ area: organizations.area, latitude: organizations.latitude, longitude: organizations.longitude }).from(organizations).where(eq(organizations.id, organizationId));
  if (saved && saved.area !== null && saved.latitude !== null && saved.longitude !== null) return { area: saved.area, latitude: saved.latitude, longitude: saved.longitude, isSaved: true };
  const [latest] = await db
    .select({ area: events.area, latitude: events.latitude, longitude: events.longitude })
    .from(events)
    .where(eq(events.organizationId, organizationId))
    .orderBy(desc(events.createdAt), desc(events.id))
    .limit(1);
  return latest ? { ...latest, isSaved: false } : null;
}

export async function saveVenuePlace(db: Database, { ownerId, place }: { ownerId: string; place: VenuePlace }): Promise<{ ok: boolean }> {
  return db.transaction(async (tx) => {
    const organization = await lockOwned(tx, ownerId);
    if (!organization) return { ok: false };
    await tx.update(organizations).set(place).where(eq(organizations.id, organization.id));
    return { ok: true };
  });
}

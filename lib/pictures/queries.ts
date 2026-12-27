import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { events, galleryPictures, groupMembers, groups, type GalleryPictureRow } from "@/lib/db/schema";
import { loadEventActor, lockEventActor } from "@/lib/events/access";
import { runsEvent } from "@/lib/events/rules";
import { GALLERY_MAX, type GalleryPictureType, type PictureOwner } from "@/lib/pictures/rules";
import { isUuid } from "@/lib/uuid";

function ownerColumn(owner: PictureOwner) {
  return owner.kind === "event" ? galleryPictures.eventId : galleryPictures.groupId;
}

function ownerValues(owner: PictureOwner) {
  return owner.kind === "event" ? { eventId: owner.id } : { groupId: owner.id };
}

/**
 * Locks the event or group row so changes to one gallery happen one at a time (the count, the
 * cover). For an event it first holds the partner's row, so staff can't be removed halfway through
 * a change. False when there is no such event or group.
 */
async function lockOwner(tx: Database, owner: PictureOwner, userId: string): Promise<boolean> {
  if (owner.kind === "event") await lockEventActor(tx, userId);
  const table = owner.kind === "event" ? events : groups;
  const rows = await tx.select({ id: table.id }).from(table).where(eq(table.id, owner.id)).for("update");
  return rows.length > 0;
}

/**
 * Whether `userId` may change this gallery: someone who runs the event, or one of the group's organizers.
 * The same people who may edit the event or the group.
 */
export async function canEditGallery(db: Database, owner: PictureOwner, userId: string): Promise<boolean> {
  if (!isUuid(owner.id) || !userId) return false;
  if (owner.kind === "event") {
    const [row] = await db.select({ organizerId: events.organizerId, organizationId: events.organizationId }).from(events).where(eq(events.id, owner.id));
    return row ? runsEvent(row, await loadEventActor(db, userId), "runEvents") : false;
  }
  const [row] = await db
    .select({ role: groupMembers.role })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, owner.id), eq(groupMembers.userId, userId)));
  return row?.role === "organizer";
}

/** The gallery, cover first, then oldest first. */
export async function listGallery(db: Database, owner: PictureOwner): Promise<GalleryPictureRow[]> {
  if (!isUuid(owner.id)) return [];
  return db
    .select()
    .from(galleryPictures)
    .where(eq(ownerColumn(owner), owner.id))
    .orderBy(desc(galleryPictures.isCover), asc(galleryPictures.createdAt), asc(galleryPictures.id));
}

export async function countGallery(db: Database, owner: PictureOwner): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(galleryPictures)
    .where(eq(ownerColumn(owner), owner.id));
  return row.count;
}

export type AddPictureResult = { ok: true; isCover: boolean } | { ok: false; reason: "no-owner" | "full" | "not-allowed" };

/** Records a stored file in the gallery. The first picture becomes the cover. */
export async function addGalleryPicture(
  db: Database,
  input: { owner: PictureOwner; userId: string; id: string; storageKey: string; contentType: GalleryPictureType; now: Date },
): Promise<AddPictureResult> {
  return db.transaction(async (tx) => {
    if (!(await lockOwner(tx, input.owner, input.userId))) return { ok: false, reason: "no-owner" };
    // Checked again under the lock: an organizer who left (or a host who lost the event) while the
    // file uploaded must not publish it. Group changes take the same lock.
    if (!(await canEditGallery(tx, input.owner, input.userId))) return { ok: false, reason: "not-allowed" };
    const count = await countGallery(tx, input.owner);
    if (count >= GALLERY_MAX) return { ok: false, reason: "full" };
    const isCover = count === 0;
    await tx.insert(galleryPictures).values({
      id: input.id,
      ...ownerValues(input.owner),
      storageKey: input.storageKey,
      contentType: input.contentType,
      isCover,
      createdAt: input.now,
    });
    return { ok: true, isCover };
  });
}

/**
 * Takes a picture out of the gallery. The row stays, with no owner, until sweepOrphanPictures has
 * deleted the stored file. If it was the cover, the oldest picture left becomes the cover.
 * False when the picture isn't in this gallery, or `userId` can no longer change it (checked under the lock).
 */
export async function detachGalleryPicture(
  db: Database,
  { owner, userId, pictureId }: { owner: PictureOwner; userId: string; pictureId: string },
): Promise<boolean> {
  if (!isUuid(pictureId) || !isUuid(owner.id)) return false;
  return db.transaction(async (tx) => {
    if (!(await lockOwner(tx, owner, userId))) return false;
    if (!(await canEditGallery(tx, owner, userId))) return false;
    const [removed] = await tx
      .update(galleryPictures)
      .set({ eventId: null, groupId: null, isCover: false })
      .where(and(eq(galleryPictures.id, pictureId), eq(ownerColumn(owner), owner.id)))
      .returning({ id: galleryPictures.id });
    if (!removed) return false;
    const [cover] = await tx
      .select({ id: galleryPictures.id })
      .from(galleryPictures)
      .where(and(eq(ownerColumn(owner), owner.id), eq(galleryPictures.isCover, true)));
    if (!cover) {
      const [oldest] = await tx
        .select({ id: galleryPictures.id })
        .from(galleryPictures)
        .where(eq(ownerColumn(owner), owner.id))
        .orderBy(asc(galleryPictures.createdAt), asc(galleryPictures.id))
        .limit(1);
      if (oldest) await tx.update(galleryPictures).set({ isCover: true }).where(eq(galleryPictures.id, oldest.id));
    }
    return true;
  });
}

/**
 * Makes this picture the gallery's cover, if `userId` may still edit the gallery once it is locked
 * (an organizer who leaves meanwhile takes the same lock). "no-picture" when it isn't in this gallery.
 */
export async function setGalleryCover(
  db: Database,
  { owner, userId, pictureId }: { owner: PictureOwner; userId: string; pictureId: string },
): Promise<"ok" | "not-allowed" | "no-picture"> {
  if (!isUuid(pictureId) || !isUuid(owner.id)) return "no-picture";
  return db.transaction(async (tx) => {
    if (!(await lockOwner(tx, owner, userId))) return "no-picture";
    if (!(await canEditGallery(tx, owner, userId))) return "not-allowed";
    const [picture] = await tx
      .select({ id: galleryPictures.id })
      .from(galleryPictures)
      .where(and(eq(galleryPictures.id, pictureId), eq(ownerColumn(owner), owner.id)));
    if (!picture) return "no-picture";
    // Unset first: the unique index allows one cover per gallery at every moment.
    await tx.update(galleryPictures).set({ isCover: false }).where(and(eq(ownerColumn(owner), owner.id), eq(galleryPictures.isCover, true)));
    await tx.update(galleryPictures).set({ isCover: true }).where(eq(galleryPictures.id, pictureId));
    return "ok";
  });
}

/** The cover's storage key for each of these events or groups that has one. */
export async function coverKeys(db: Database, kind: PictureOwner["kind"], ids: readonly string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter(isUuid))];
  if (wanted.length === 0) return new Map();
  const column = kind === "event" ? galleryPictures.eventId : galleryPictures.groupId;
  const rows = await db
    .select({ ownerId: column, key: galleryPictures.storageKey })
    .from(galleryPictures)
    .where(and(inArray(column, wanted), eq(galleryPictures.isCover, true)));
  return new Map(rows.flatMap((row) => (row.ownerId ? [[row.ownerId, row.key] as const] : [])));
}

/** Pictures with no event or group any more (removed, or their owner deleted), oldest first. */
export async function listOrphanPictures(db: Database, limit: number): Promise<{ id: string; storageKey: string }[]> {
  return db
    .select({ id: galleryPictures.id, storageKey: galleryPictures.storageKey })
    .from(galleryPictures)
    .where(and(isNull(galleryPictures.eventId), isNull(galleryPictures.groupId)))
    .orderBy(asc(galleryPictures.createdAt))
    .limit(limit);
}

/** Forgets orphan rows once their files are gone; rows that got an owner meanwhile are kept. */
export async function deleteOrphanRows(db: Database, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await db
    .delete(galleryPictures)
    .where(and(inArray(galleryPictures.id, [...ids]), isNull(galleryPictures.eventId), isNull(galleryPictures.groupId)));
}

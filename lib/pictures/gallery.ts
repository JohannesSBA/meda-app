import { randomUUID } from "node:crypto";
import type { Database } from "@/lib/db/client";
import {
  addGalleryPicture,
  canEditGallery,
  countGallery,
  coverKeys,
  deleteOrphanRows,
  detachGalleryPicture,
  listGallery,
  listOrphanPictures,
  setGalleryCover,
} from "@/lib/pictures/queries";
import { checkGalleryPicture, hasRoomFor, pictureKey, type PictureOwner } from "@/lib/pictures/rules";
import type { PictureStore } from "@/lib/pictures/store";

/**
 * Event and group galleries (issue #78): who may change them, and keeping the stored files and
 * the database rows in step. Takes the database and the store so tests can pass their own.
 */

export type GalleryPicture = { id: string; url: string; isCover: boolean };

export type UploadResult =
  | { ok: true; isCover: boolean }
  | { ok: false; reason: "not-allowed" | "full" | "missing" | "too-large" | "not-an-image" | "storage-off" };

export type GalleryDeps = {
  db: Database;
  store: PictureStore;
  storageOn: boolean;
  /** Reports an error that was recovered from (lib/errors reportError in the app). */
  report: (error: unknown, details: Record<string, unknown>) => Promise<void>;
};

/** Checks the file, stores it, then records it. A file whose row can't be written is deleted again. */
export async function uploadGalleryPicture(
  { db, store, storageOn, report }: GalleryDeps,
  { owner, userId, data, now }: { owner: PictureOwner; userId: string; data: Uint8Array; now: Date },
): Promise<UploadResult> {
  if (!(await canEditGallery(db, owner, userId))) return { ok: false, reason: "not-allowed" };
  if (!storageOn) return { ok: false, reason: "storage-off" };
  const check = checkGalleryPicture(data);
  if (!check.ok) return check;
  // Checked again under a lock when recording; this only saves storing a file that can't be kept.
  if (!hasRoomFor(await countGallery(db, owner))) return { ok: false, reason: "full" };

  const id = randomUUID();
  const storageKey = pictureKey(owner, id, check.contentType);
  await store.put(storageKey, data, check.contentType);
  try {
    const added = await addGalleryPicture(db, { owner, userId, id, storageKey, contentType: check.contentType, now });
    if (!added.ok) {
      await store.remove([storageKey]);
      return { ok: false, reason: added.reason === "full" ? "full" : "not-allowed" };
    }
    return added;
  } catch (error) {
    // The row failure is what gets reported (rethrown below). A file that also won't delete is
    // left in storage with no row pointing at it, so it is reported on its own.
    await store.remove([storageKey]).catch((cleanup: unknown) => report(cleanup, { owner, storageKey }));
    throw error;
  }
}

export type GalleryChangeResult = { ok: true } | { ok: false; reason: "not-allowed" | "no-picture" };

/** Takes the picture out of the gallery now; its file is deleted straight after, or by the next sweep. */
export async function removeGalleryPicture(
  deps: GalleryDeps,
  { owner, userId, pictureId }: { owner: PictureOwner; userId: string; pictureId: string },
): Promise<GalleryChangeResult> {
  if (!(await canEditGallery(deps.db, owner, userId))) return { ok: false, reason: "not-allowed" };
  if (!(await detachGalleryPicture(deps.db, { owner, userId, pictureId }))) return { ok: false, reason: "no-picture" };
  // The picture is already gone from the page. If its file won't delete now, it is reported and
  // its row stays, so the scheduled sweep (/api/cron/sweep-pictures) tries again.
  try {
    await sweepOrphanPictures(deps);
  } catch (error) {
    await deps.report(error, { owner, pictureId });
  }
  return { ok: true };
}

export async function makeGalleryCover(
  { db }: GalleryDeps,
  { owner, userId, pictureId }: { owner: PictureOwner; userId: string; pictureId: string },
): Promise<GalleryChangeResult> {
  if (!(await canEditGallery(db, owner, userId))) return { ok: false, reason: "not-allowed" };
  const result = await setGalleryCover(db, { owner, userId, pictureId });
  return result === "ok" ? { ok: true } : { ok: false, reason: result };
}

/** The gallery as pages show it: cover first. Empty while storage is off (there is nowhere to read from). */
export async function loadGallery({ db, store, storageOn }: GalleryDeps, owner: PictureOwner): Promise<GalleryPicture[]> {
  if (!storageOn) return [];
  const rows = await listGallery(db, owner);
  return rows.map((row) => ({ id: row.id, url: store.url(row.storageKey), isCover: row.isCover }));
}

/** Cover addresses for lists and cards, by event or group id. Missing ids have no cover. */
export async function loadCoverUrls(
  { db, store, storageOn }: GalleryDeps,
  kind: PictureOwner["kind"],
  ids: readonly string[],
): Promise<Map<string, string>> {
  if (!storageOn) return new Map();
  const keys = await coverKeys(db, kind, ids);
  return new Map([...keys].map(([id, key]) => [id, store.url(key)]));
}

/** How many orphan files one sweep deletes at most. */
export const SWEEP_BATCH = 200;

/**
 * Deletes the stored files of pictures that lost their event or group (removed by a host, or the
 * group was deleted), then their rows. A file that fails to delete keeps its row for the next sweep.
 */
export async function sweepOrphanPictures({ db, store, storageOn }: Pick<GalleryDeps, "db" | "store" | "storageOn">): Promise<{ deleted: number }> {
  // With storage off there is no way to delete the files, so the rows (the only record of their
  // keys) must stay until it is set up again.
  if (!storageOn) return { deleted: 0 };
  const orphans = await listOrphanPictures(db, SWEEP_BATCH);
  if (orphans.length === 0) return { deleted: 0 };
  await store.remove(orphans.map((orphan) => orphan.storageKey));
  await deleteOrphanRows(
    db,
    orphans.map((orphan) => orphan.id),
  );
  return { deleted: orphans.length };
}

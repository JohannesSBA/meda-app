import "server-only";
import { getDb } from "@/lib/db/client";
import { reportError, withErrorReporting } from "@/lib/errors";
import {
  loadCoverUrls,
  loadGallery,
  makeGalleryCover,
  removeGalleryPicture,
  sweepOrphanPictures,
  uploadGalleryPicture,
  type GalleryDeps,
} from "@/lib/pictures/gallery";
import type { PictureOwner } from "@/lib/pictures/rules";
import { pictureStorageConfig, type PictureStorageConfig } from "@/lib/pictures/store-config";
import { pictureStoreFor } from "@/lib/pictures/store";

/**
 * Picture storage as the environment sets it up (lib/pictures/store-config.ts). Half-set storage
 * keys turn uploads off and log why, rather than taking every page down.
 */
export const PICTURE_STORAGE: PictureStorageConfig = (() => {
  try {
    return pictureStorageConfig(process.env);
  } catch (error) {
    console.error(error);
    return { driver: "off" };
  }
})();

function deps(): GalleryDeps {
  const db = getDb();
  return {
    db,
    store: pictureStoreFor(PICTURE_STORAGE, db),
    storageOn: PICTURE_STORAGE.driver !== "off",
    report: async (error, details) => {
      await reportError(error, { operation: "pictures.cleanup", details });
    },
  };
}

type Change = { owner: PictureOwner; userId: string; pictureId: string };

export const uploadPicture = withErrorReporting(
  ({ owner, userId }: { owner: PictureOwner; userId: string; data: Uint8Array; now: Date }) => ({
    operation: "pictures.upload",
    userId,
    details: { owner: owner.kind, ownerId: owner.id },
  }),
  (input: { owner: PictureOwner; userId: string; data: Uint8Array; now: Date }) => uploadGalleryPicture(deps(), input),
);

export const removePicture = withErrorReporting(
  ({ owner, userId, pictureId }: Change) => ({ operation: "pictures.remove", userId, details: { owner: owner.kind, ownerId: owner.id, pictureId } }),
  (input: Change) => removeGalleryPicture(deps(), input),
);

export const makeCover = withErrorReporting(
  ({ owner, userId, pictureId }: Change) => ({ operation: "pictures.make_cover", userId, details: { owner: owner.kind, ownerId: owner.id, pictureId } }),
  (input: Change) => makeGalleryCover(deps(), input),
);

export const loadPictures = withErrorReporting(
  (owner: PictureOwner) => ({ operation: "pictures.load", details: { owner: owner.kind, ownerId: owner.id } }),
  (owner: PictureOwner) => loadGallery(deps(), owner),
);

/** Cover addresses by id, for the events or groups a list shows. */
export const loadCovers = withErrorReporting(
  ({ kind }: { kind: PictureOwner["kind"]; ids: readonly string[] }) => ({ operation: "pictures.load_covers", details: { owner: kind } }),
  ({ kind, ids }: { kind: PictureOwner["kind"]; ids: readonly string[] }) => loadCoverUrls(deps(), kind, ids),
);

export const sweepPictures = withErrorReporting({ operation: "pictures.sweep" }, () => sweepOrphanPictures(deps()));

/** Whether uploads work here: forms say so when they don't. */
export function picturesEnabled(): boolean {
  return PICTURE_STORAGE.driver !== "off";
}

import { DeleteObjectsCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { inArray } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { storedPictureFiles } from "@/lib/db/schema";
import { databasePictureUrl, type PictureStorageConfig } from "@/lib/pictures/store-config";
import type { GalleryPictureType } from "@/lib/pictures/rules";

/** Where picture files go. Keys come from pictureKey (lib/pictures/rules.ts). */
export type PictureStore = {
  put(key: string, data: Uint8Array, contentType: GalleryPictureType): Promise<void>;
  /** Deletes these files; keys that aren't there are fine. */
  remove(keys: readonly string[]): Promise<void>;
  /** The address a page links to show the file. */
  url(key: string): string;
};

/** A stored file never changes (a new upload gets a new key), so browsers may keep it for good. */
export const PICTURE_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** The send() of an S3 client: swappable in tests. */
type S3Send = Pick<S3Client, "send">;

/** An S3-compatible bucket, the store deployed apps use. */
export function s3PictureStore(config: Extract<PictureStorageConfig, { driver: "s3" }>, client?: S3Send): PictureStore {
  const s3: S3Send =
    client ??
    new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      // S3-compatible storage often wants bucket names in the path and no checksums it doesn't ask for.
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  return {
    async put(key, data, contentType) {
      await s3.send(
        new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: data, ContentType: contentType, CacheControl: PICTURE_CACHE_CONTROL }),
      );
    },
    async remove(keys) {
      // S3 deletes up to 1,000 keys a request.
      for (let start = 0; start < keys.length; start += 1000) {
        const batch = keys.slice(start, start + 1000);
        const result = await s3.send(
          new DeleteObjectsCommand({ Bucket: config.bucket, Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true } }),
        );
        const failed = (result.Errors ?? []).filter((error) => error.Code !== "NoSuchKey");
        if (failed.length > 0) throw new Error(`Couldn't delete ${failed.length} picture(s): ${failed[0].Code ?? "unknown"} ${failed[0].Key ?? ""}`);
      }
    },
    url: (key) => `${config.publicUrl}/${key}`,
  };
}

/** Files in Postgres, for local development and tests (PICTURE_STORAGE=database). */
export function databasePictureStore(db: Database): PictureStore {
  return {
    async put(key, data, contentType) {
      await db.insert(storedPictureFiles).values({ key, contentType, data });
    },
    async remove(keys) {
      if (keys.length === 0) return;
      await db.delete(storedPictureFiles).where(inArray(storedPictureFiles.key, [...keys]));
    },
    url: databasePictureUrl,
  };
}

/** Uploading is off: nothing to store, so nothing to show either. */
export const offPictureStore: PictureStore = {
  async put() {
    throw new Error("Picture storage isn't set up (docs/local-setup.md).");
  },
  // Refuses rather than pretending: a "deleted" file whose row is then dropped would stay public
  // and be forgotten (sweepOrphanPictures also skips while storage is off).
  async remove(keys) {
    if (keys.length > 0) throw new Error("Picture storage isn't set up, so stored pictures can't be deleted.");
  },
  url: () => "",
};

export function pictureStoreFor(config: PictureStorageConfig, db: Database): PictureStore {
  if (config.driver === "s3") return s3PictureStore(config);
  if (config.driver === "database") return databasePictureStore(db);
  return offPictureStore;
}

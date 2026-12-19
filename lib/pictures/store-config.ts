/**
 * Where event and group pictures are kept (issue #78), chosen from the environment:
 *
 * - Neon object storage, the owner's choice: an S3-compatible bucket per Neon branch. Set
 *   `PICTURE_BUCKET`, `PICTURE_S3_ENDPOINT`, `PICTURE_S3_ACCESS_KEY_ID`, `PICTURE_S3_SECRET_ACCESS_KEY`
 *   and optionally `PICTURE_S3_REGION`, copied from Neon's storage keys (which Neon names AWS_*).
 *   Meda's own names, so AWS keys set for something else never send pictures to the wrong place.
 *   The bucket's access must be `public_read`, so pages can link the files directly;
 *   `PICTURE_PUBLIC_URL` overrides where they are read from.
 * - `PICTURE_STORAGE=database` keeps them in Postgres instead (table `stored_picture_files`), for
 *   local development and tests without storage keys. Never in production: the files would bloat
 *   the database.
 * - Neither: uploading is off and the forms say so. Pages still show the fallback.
 */

export type PictureStorageConfig =
  | {
      driver: "s3";
      endpoint: string;
      region: string;
      bucket: string;
      accessKeyId: string;
      secretAccessKey: string;
      /** Base address files are read from: `<publicUrl>/<key>`. */
      publicUrl: string;
    }
  | { driver: "database" }
  | { driver: "off" };

type StorageVariable =
  | "PICTURE_S3_ENDPOINT"
  | "PICTURE_S3_ACCESS_KEY_ID"
  | "PICTURE_S3_SECRET_ACCESS_KEY"
  | "PICTURE_S3_REGION"
  | "PICTURE_BUCKET"
  | "PICTURE_PUBLIC_URL"
  | "PICTURE_STORAGE"
  | "VERCEL_ENV";

type StorageEnv = Readonly<Partial<Record<StorageVariable, string>>> | NodeJS.ProcessEnv;

const S3_VARIABLES = ["PICTURE_BUCKET", "PICTURE_S3_ENDPOINT", "PICTURE_S3_ACCESS_KEY_ID", "PICTURE_S3_SECRET_ACCESS_KEY"] as const;

export function pictureStorageConfig(env: StorageEnv): PictureStorageConfig {
  const value = (name: StorageVariable) => env[name]?.trim() ?? "";
  const present = S3_VARIABLES.filter((name) => value(name));
  if (present.length === S3_VARIABLES.length) {
    const endpoint = value("PICTURE_S3_ENDPOINT").replace(/\/+$/, "");
    const bucket = value("PICTURE_BUCKET");
    return {
      driver: "s3",
      endpoint,
      // Neon ignores the region but the S3 client needs one.
      region: value("PICTURE_S3_REGION") || "us-east-1",
      bucket,
      accessKeyId: value("PICTURE_S3_ACCESS_KEY_ID"),
      secretAccessKey: value("PICTURE_S3_SECRET_ACCESS_KEY"),
      publicUrl: (value("PICTURE_PUBLIC_URL") || `${endpoint}/${encodeURIComponent(bucket)}`).replace(/\/+$/, ""),
    };
  }
  if (present.length > 0) {
    const missing = S3_VARIABLES.filter((name) => !value(name));
    throw new Error(`Picture storage is half set up: ${missing.join(", ")} missing (see docs/local-setup.md).`);
  }
  if (value("PICTURE_STORAGE") === "database") {
    // Vercel's production deploys only: `next start` runs locally and in e2e with NODE_ENV=production too.
    if (value("VERCEL_ENV") === "production") throw new Error("PICTURE_STORAGE=database is for local work only; set up Neon object storage.");
    return { driver: "database" };
  }
  return { driver: "off" };
}

/** Where the database driver serves a stored file. */
export function databasePictureUrl(key: string): string {
  return `/api/pictures/${key}`;
}

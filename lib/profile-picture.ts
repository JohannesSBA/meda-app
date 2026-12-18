/**
 * Rules for profile pictures, shared by the browser (which resizes before uploading), the
 * server (which checks what arrives) and the database (which refuses anything else).
 * No server or database code here, so the upload form can import it.
 */

/** Side of the square the browser resizes pictures to, in pixels: sharp at 2x for the largest avatar. */
export const PROFILE_PICTURE_SIZE = 256;
/** Largest upload accepted, in bytes. A 256px JPEG or WebP is far smaller; this only stops abuse. */
export const PROFILE_PICTURE_MAX_BYTES = 200_000;
export const PROFILE_PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ProfilePictureType = (typeof PROFILE_PICTURE_TYPES)[number];

/** Reads the file's first bytes to tell what it really is, whatever name or type the browser claimed. */
export function detectPictureType(data: Uint8Array): ProfilePictureType | null {
  const starts = (...signature: number[]) => signature.every((byte, index) => data[index] === byte);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  // "RIFF", 4 size bytes, then "WEBP".
  if (starts(0x52, 0x49, 0x46, 0x46) && [0x57, 0x45, 0x42, 0x50].every((byte, index) => data[8 + index] === byte)) {
    return "image/webp";
  }
  return null;
}

export type PictureCheck =
  | { ok: true; contentType: ProfilePictureType }
  | { ok: false; reason: "missing" | "too-large" | "not-an-image" };

/** Checks an uploaded picture's size and real type. */
export function checkProfilePicture(data: Uint8Array): PictureCheck {
  if (data.byteLength === 0) return { ok: false, reason: "missing" };
  if (data.byteLength > PROFILE_PICTURE_MAX_BYTES) return { ok: false, reason: "too-large" };
  const contentType = detectPictureType(data);
  return contentType ? { ok: true, contentType } : { ok: false, reason: "not-an-image" };
}

/**
 * The part of a `width` × `height` image to draw so it fills a square without stretching:
 * the largest centered square.
 */
export function centerSquare(width: number, height: number): { x: number; y: number; side: number } {
  if (!(width > 0 && height > 0)) throw new RangeError(`Expected a positive image size, got ${width}×${height}`);
  const side = Math.min(width, height);
  return { x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), side };
}

/** Where a person's uploaded picture is served. `version` changes on every upload so caches never show an old one. */
export function profilePictureUrl(userId: string, version: number): string {
  return `/api/profile-pictures/${encodeURIComponent(userId)}?v=${version}`;
}

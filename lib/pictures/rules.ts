/**
 * Rules for event and group pictures (issue #78), shared by the browser (which resizes before
 * uploading), the server (which checks what arrives) and the database (which refuses anything
 * else). No server or database code here, so the upload form can import it.
 *
 * Each event and each group has a small gallery: up to GALLERY_MAX pictures, one of them the
 * cover. The cover is what lists, cards and the top of the page show.
 */
import { detectPictureType, PROFILE_PICTURE_TYPES, type ProfilePictureType } from "@/lib/profile/picture-rules";

/** Most pictures one event or group can have. */
export const GALLERY_MAX = 6;
/** The browser scales a picture so its longer side is at most this many pixels: sharp on a wide screen. */
export const GALLERY_PICTURE_LONG_EDGE = 1600;
/** Largest upload accepted, in bytes. A 1600px WebP or JPEG is well under this; it only stops abuse. */
export const GALLERY_PICTURE_MAX_BYTES = 1_500_000;
/** Same types as profile pictures, found the same way: by the file's first bytes. */
export const GALLERY_PICTURE_TYPES = PROFILE_PICTURE_TYPES;
export type GalleryPictureType = ProfilePictureType;

/** Whose gallery a picture is in. */
export type PictureOwner = { kind: "event"; id: string } | { kind: "group"; id: string };

export type GalleryPictureCheck =
  | { ok: true; contentType: GalleryPictureType }
  | { ok: false; reason: "missing" | "too-large" | "not-an-image" };

/** Checks an uploaded picture's size and real type, whatever name or type the browser claimed. */
export function checkGalleryPicture(data: Uint8Array): GalleryPictureCheck {
  if (data.byteLength === 0) return { ok: false, reason: "missing" };
  if (data.byteLength > GALLERY_PICTURE_MAX_BYTES) return { ok: false, reason: "too-large" };
  const contentType = detectPictureType(data);
  return contentType ? { ok: true, contentType } : { ok: false, reason: "not-an-image" };
}

const EXTENSIONS: Record<GalleryPictureType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Where a picture is stored: `events/<event id>/<picture id>.webp`. The picture id is new on every
 * upload, so a stored file never changes and can be cached for good.
 */
export function pictureKey(owner: PictureOwner, pictureId: string, contentType: GalleryPictureType): string {
  if (!owner.id || !pictureId) throw new Error("pictureKey needs the owner's id and the picture's id");
  return `${owner.kind}s/${owner.id}/${pictureId}.${EXTENSIONS[contentType]}`;
}

/** Keys pictureKey makes, and nothing else: guards the route that serves stored files. */
const KEY_PATTERN = /^(events|groups)\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function isPictureKey(value: string): boolean {
  return KEY_PATTERN.test(value);
}

/**
 * The size to scale a `width` × `height` picture to so its longer side is at most `longEdge`,
 * keeping its shape. Pictures already small enough keep their size.
 */
export function fitWithin(width: number, height: number, longEdge = GALLERY_PICTURE_LONG_EDGE): { width: number; height: number } {
  if (!(width > 0 && height > 0)) throw new RangeError(`Expected a positive image size, got ${width}×${height}`);
  const scale = Math.min(1, longEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export type GalleryChange = { ok: true } | { ok: false; reason: "not-allowed" | "full" | "no-picture" };

/** Whether one more picture fits in a gallery that already holds `count`. */
export function hasRoomFor(count: number): boolean {
  return count < GALLERY_MAX;
}

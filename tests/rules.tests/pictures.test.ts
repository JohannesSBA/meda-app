import { describe, expect, it } from "vitest";
import { checkGalleryPicture, fitWithin, GALLERY_MAX, GALLERY_PICTURE_MAX_BYTES, hasRoomFor, isPictureKey, pictureKey } from "@/lib/pictures/rules";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const EVENT = "0b4c1f6e-2f1c-4a51-9d1e-5a4a1b0c9e11";
const PICTURE = "7d3c2a10-6e55-4b5f-8a2d-1c2b3d4e5f60";

describe("checkGalleryPicture", () => {
  it("accepts a real picture and names its type from its bytes", () => {
    expect(checkGalleryPicture(JPEG)).toEqual({ ok: true, contentType: "image/jpeg" });
  });

  it("refuses an empty upload, an oversized one and a file that isn't a picture", () => {
    expect(checkGalleryPicture(new Uint8Array())).toEqual({ ok: false, reason: "missing" });
    const big = new Uint8Array(GALLERY_PICTURE_MAX_BYTES + 1);
    big.set(JPEG);
    expect(checkGalleryPicture(big)).toEqual({ ok: false, reason: "too-large" });
    expect(checkGalleryPicture(new TextEncoder().encode("<svg onload=alert(1)>"))).toEqual({ ok: false, reason: "not-an-image" });
  });

  it("allows a picture right at the limit", () => {
    const edge = new Uint8Array(GALLERY_PICTURE_MAX_BYTES);
    edge.set(JPEG);
    expect(checkGalleryPicture(edge).ok).toBe(true);
  });
});

describe("pictureKey", () => {
  it("files pictures under their owner with an extension for their type", () => {
    expect(pictureKey({ kind: "event", id: EVENT }, PICTURE, "image/webp")).toBe(`events/${EVENT}/${PICTURE}.webp`);
    expect(pictureKey({ kind: "group", id: EVENT }, PICTURE, "image/jpeg")).toBe(`groups/${EVENT}/${PICTURE}.jpg`);
  });

  it("recognises only keys it makes", () => {
    expect(isPictureKey(pictureKey({ kind: "event", id: EVENT }, PICTURE, "image/png"))).toBe(true);
    expect(isPictureKey(`events/${EVENT}/../../etc/passwd`)).toBe(false);
    expect(isPictureKey(`profiles/${EVENT}/${PICTURE}.jpg`)).toBe(false);
    expect(isPictureKey(`events/${EVENT}/${PICTURE}.svg`)).toBe(false);
  });
});

describe("fitWithin", () => {
  it("scales the longer side down to the limit and keeps the shape", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(1080, 1920)).toEqual({ width: 900, height: 1600 });
  });

  it("never scales a small picture up", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("refuses a picture with no size", () => {
    expect(() => fitWithin(0, 10)).toThrow(RangeError);
  });
});

describe("hasRoomFor", () => {
  it(`allows up to ${GALLERY_MAX} pictures`, () => {
    expect(hasRoomFor(GALLERY_MAX - 1)).toBe(true);
    expect(hasRoomFor(GALLERY_MAX)).toBe(false);
  });
});

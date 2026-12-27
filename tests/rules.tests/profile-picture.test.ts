import { describe, expect, it } from "vitest";
import {
  centerSquare,
  checkProfilePicture,
  detectPictureType,
  PROFILE_PICTURE_MAX_BYTES,
  profilePictureUrl,
} from "@/lib/profile/picture-rules";

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0]);

describe("detectPictureType", () => {
  it("reads JPEG, PNG and WebP from their first bytes", () => {
    expect(detectPictureType(JPEG)).toBe("image/jpeg");
    expect(detectPictureType(PNG)).toBe("image/png");
    expect(detectPictureType(WEBP)).toBe("image/webp");
  });

  it("rejects anything else, including other RIFF files", () => {
    expect(detectPictureType(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(detectPictureType(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45]))).toBeNull();
    expect(detectPictureType(new Uint8Array())).toBeNull();
  });
});

describe("checkProfilePicture", () => {
  it("accepts a small real picture", () => {
    expect(checkProfilePicture(WEBP)).toEqual({ ok: true, contentType: "image/webp" });
  });

  it("says why a picture is refused", () => {
    expect(checkProfilePicture(new Uint8Array())).toEqual({ ok: false, reason: "missing" });
    const huge = new Uint8Array(PROFILE_PICTURE_MAX_BYTES + 1);
    huge.set(JPEG);
    expect(checkProfilePicture(huge)).toEqual({ ok: false, reason: "too-large" });
    expect(checkProfilePicture(new TextEncoder().encode("hello"))).toEqual({ ok: false, reason: "not-an-image" });
  });
});

describe("centerSquare", () => {
  it("takes the middle of a wide or tall picture", () => {
    expect(centerSquare(400, 300)).toEqual({ x: 50, y: 0, side: 300 });
    expect(centerSquare(300, 401)).toEqual({ x: 0, y: 50, side: 300 });
    expect(centerSquare(256, 256)).toEqual({ x: 0, y: 0, side: 256 });
  });

  it("refuses an empty picture", () => {
    expect(() => centerSquare(0, 10)).toThrow(RangeError);
  });
});

describe("profilePictureUrl", () => {
  it("includes the version so each upload gets a new address", () => {
    expect(profilePictureUrl("user 1", 42)).toBe("/api/profile-pictures/user%201?v=42");
  });
});

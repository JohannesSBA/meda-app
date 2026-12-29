// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { profilePictures } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { deleteProfilePicture, findProfilePicture, saveProfilePicture } from "@/lib/profile/picture-queries";

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9]);

describe("profile pictures", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await addPeople(db, "user-1", "user-2");
  });

  afterAll(async () => {
    await close();
  });

  it("stores the bytes, replaces them on the next upload and returns a version", async () => {
    const first = new Date("2026-12-18T09:00:00Z");
    expect(await saveProfilePicture(db, { userId: "user-1", contentType: "image/jpeg", data: JPEG, now: first })).toBe(
      first.getTime(),
    );
    await saveProfilePicture(db, { userId: "user-1", contentType: "image/png", data: PNG, now: new Date("2026-12-18T10:00:00Z") });

    const picture = await findProfilePicture(db, "user-1");
    expect(picture?.contentType).toBe("image/png");
    expect(Array.from(picture?.data ?? [])).toEqual(Array.from(PNG));
    expect(await db.select().from(profilePictures)).toHaveLength(1);
  });

  it("finds nothing for someone without a picture, and deletes", async () => {
    await saveProfilePicture(db, { userId: "user-2", contentType: "image/jpeg", data: JPEG, now: new Date() });
    await deleteProfilePicture(db, "user-2");
    expect(await findProfilePicture(db, "user-2")).toBeNull();
  });

  it("refuses types and sizes outside the rules at the database too", async () => {
    await expect(
      db.insert(profilePictures).values({ userId: "user-3", contentType: "image/svg+xml" as "image/png", data: PNG }),
    ).rejects.toThrow();
    await expect(
      db.insert(profilePictures).values({ userId: "user-3", contentType: "image/png", data: new Uint8Array(200_001) }),
    ).rejects.toThrow();
  });
});

// @vitest-environment node
import { DeleteObjectsCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { storedPictureFiles } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { databasePictureStore, offPictureStore, s3PictureStore } from "@/lib/pictures/store";

const CONFIG = {
  driver: "s3" as const,
  endpoint: "https://storage.example",
  region: "us-east-1",
  bucket: "pictures",
  accessKeyId: "key",
  secretAccessKey: "secret",
  publicUrl: "https://storage.example/pictures",
};
const DATA = new Uint8Array([0xff, 0xd8, 0xff, 1]);

describe("s3PictureStore", () => {
  it("uploads with the picture's type and a cache-forever header", async () => {
    const send = vi.fn().mockResolvedValue({});
    await s3PictureStore(CONFIG, { send } as never).put("events/a/b.jpg", DATA, "image/jpeg");
    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: "pictures",
      Key: "events/a/b.jpg",
      ContentType: "image/jpeg",
      CacheControl: "public, max-age=31536000, immutable",
    });
  });

  it("deletes in batches of 1,000 and ignores keys already gone", async () => {
    const send = vi.fn().mockResolvedValue({ Errors: [{ Code: "NoSuchKey", Key: "x" }] });
    const keys = Array.from({ length: 1001 }, (_, index) => `events/a/${index}.jpg`);
    await s3PictureStore(CONFIG, { send } as never).remove(keys);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toBeInstanceOf(DeleteObjectsCommand);
    expect(send.mock.calls[0][0].input.Delete.Objects).toHaveLength(1000);
    expect(send.mock.calls[1][0].input.Delete.Objects).toEqual([{ Key: "events/a/1000.jpg" }]);
  });

  it("fails when storage refuses a delete, so the row is kept for the next sweep", async () => {
    const send = vi.fn().mockResolvedValue({ Errors: [{ Code: "AccessDenied", Key: "events/a/b.jpg" }] });
    await expect(s3PictureStore(CONFIG, { send } as never).remove(["events/a/b.jpg"])).rejects.toThrow(/AccessDenied/);
  });

  it("links files at the bucket's public address", () => {
    expect(s3PictureStore(CONFIG, { send: vi.fn() } as never).url("events/a/b.jpg")).toBe("https://storage.example/pictures/events/a/b.jpg");
  });
});

describe("databasePictureStore", () => {
  let db: Database;
  let close: () => Promise<void>;
  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  afterAll(async () => {
    await close();
  });

  it("keeps, serves and deletes files in Postgres", async () => {
    const store = databasePictureStore(db);
    await store.put("events/a/b.jpg", DATA, "image/jpeg");
    const [row] = await db.select().from(storedPictureFiles);
    expect(row).toMatchObject({ key: "events/a/b.jpg", contentType: "image/jpeg" });
    expect([...row.data]).toEqual([...DATA]);
    expect(store.url("events/a/b.jpg")).toBe("/api/pictures/events/a/b.jpg");
    await store.remove(["events/a/b.jpg", "events/a/missing.jpg"]);
    expect(await db.select().from(storedPictureFiles)).toEqual([]);
  });
});

describe("offPictureStore", () => {
  it("refuses to delete stored files instead of pretending it did, so their rows are kept", async () => {
    await expect(offPictureStore.remove(["events/x/y.jpg"])).rejects.toThrow(/isn't set up/);
    await expect(offPictureStore.remove([])).resolves.toBeUndefined();
  });
});

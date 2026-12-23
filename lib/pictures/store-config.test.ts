import { describe, expect, it } from "vitest";
import { pictureStorageConfig } from "@/lib/pictures/store-config";

const BUCKET = {
  PICTURE_S3_ENDPOINT: "https://storage.example.com/",
  PICTURE_S3_ACCESS_KEY_ID: "key",
  PICTURE_S3_SECRET_ACCESS_KEY: "secret",
  PICTURE_BUCKET: "meda-pictures",
};

describe("pictureStorageConfig", () => {
  it("uses the bucket when its keys and the bucket are set", () => {
    expect(pictureStorageConfig(BUCKET)).toEqual({
      driver: "s3",
      endpoint: "https://storage.example.com",
      region: "us-east-1",
      bucket: "meda-pictures",
      accessKeyId: "key",
      secretAccessKey: "secret",
      publicUrl: "https://storage.example.com/meda-pictures",
    });
  });

  it("reads files from PICTURE_PUBLIC_URL when it is set", () => {
    const config = pictureStorageConfig({ ...BUCKET, PICTURE_PUBLIC_URL: "https://pictures.meda.example/" });
    expect(config).toMatchObject({ driver: "s3", publicUrl: "https://pictures.meda.example" });
  });

  it("says which storage settings are missing when only some are set", () => {
    expect(() => pictureStorageConfig({ PICTURE_S3_ACCESS_KEY_ID: "key", PICTURE_S3_SECRET_ACCESS_KEY: "secret" })).toThrow(
      /PICTURE_BUCKET, PICTURE_S3_ENDPOINT missing/,
    );
  });

  it("keeps files in Postgres only when asked, and never in production", () => {
    expect(pictureStorageConfig({ PICTURE_STORAGE: "database" })).toEqual({ driver: "database" });
    expect(pictureStorageConfig({ PICTURE_STORAGE: "database", APP_ENV: "test" })).toEqual({ driver: "database" });
    expect(() => pictureStorageConfig({ PICTURE_STORAGE: "database", APP_ENV: "production" })).toThrow(/local work only/);
  });

  it("ignores AWS keys set for something else", () => {
    expect(pictureStorageConfig({ AWS_ACCESS_KEY_ID: "other", AWS_SECRET_ACCESS_KEY: "other", PICTURE_STORAGE: "database" } as never)).toEqual({ driver: "database" });
  });

  it("turns uploads off with no storage set up", () => {
    expect(pictureStorageConfig({})).toEqual({ driver: "off" });
    expect(pictureStorageConfig({ PICTURE_S3_ACCESS_KEY_ID: " " })).toEqual({ driver: "off" });
  });
});

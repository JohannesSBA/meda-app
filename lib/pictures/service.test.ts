// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reportError = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/errors", () => ({ reportError, withErrorReporting: (_context: unknown, fn: unknown) => fn }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("picture storage settings", () => {
  it("turns storage off when half set up, and reports why once, on first use", async () => {
    vi.stubEnv("PICTURE_BUCKET", "meda-pictures");
    const { PICTURE_STORAGE, loadPictures } = await import("@/lib/pictures/service");
    expect(PICTURE_STORAGE).toEqual({ driver: "off" });
    // Nothing is reported at load: the build reads this module too.
    expect(reportError).not.toHaveBeenCalled();

    const event = { kind: "event" as const, id: "00000000-0000-4000-8000-000000000001" };
    await expect(loadPictures(event)).resolves.toEqual([]);
    await loadPictures(event);
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining("half set up") }), expect.objectContaining({ operation: "pictures.config" }));
  });

  it("reports nothing when storage is simply not set up", async () => {
    for (const name of ["PICTURE_BUCKET", "PICTURE_S3_ENDPOINT", "PICTURE_S3_ACCESS_KEY_ID", "PICTURE_S3_SECRET_ACCESS_KEY", "PICTURE_STORAGE"]) vi.stubEnv(name, "");
    const { loadPictures } = await import("@/lib/pictures/service");
    await loadPictures({ kind: "event", id: "00000000-0000-4000-8000-000000000001" });
    expect(reportError).not.toHaveBeenCalled();
  });
});

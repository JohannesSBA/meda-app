// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { saveProfilePicture } from "@/lib/profile/picture-queries";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));

const { GET } = await import("@/app/api/profile-pictures/[userId]/route");

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7]);
const get = (userId: string) => GET(new Request(`http://localhost/api/profile-pictures/${userId}`), { params: Promise.resolve({ userId }) });

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "guest", "user-1", "host");
});

afterAll(async () => {
  await close();
});

describe("GET /api/profile-pictures/[userId]", () => {
  it("serves the picture with its type, cached for good", async () => {
    await saveProfilePicture(db, { userId: "user-1", contentType: "image/png", data: PNG, now: new Date() });
    const response = await get("user-1");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG);
  });

  it("is a 404 when there is no picture", async () => {
    expect((await get("nobody")).status).toBe(404);
  });
});

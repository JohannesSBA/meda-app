// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { groups } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { getGroupForMember } from "@/lib/groups/queries";

let db: Database;
let close: () => Promise<void>;
const signedInUser = vi.fn();
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
/** Set to act as an admin viewing Meda as this person (issue #80). */
const blockedWhileViewingAs = vi.hoisted(() => vi.fn<() => Promise<string | null>>(async () => null));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
const redirect = vi.fn((url: string) => {
  throw new Error(`redirect:${url}`);
});
vi.mock("next/navigation", () => ({ redirect }));

const { createGroupAction } = await import("@/app/(app)/my-groups/actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "user-me");
});

beforeEach(async () => {
  await db.delete(groups);
  redirect.mockClear();
  signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe", email: "abebe@example.com" });
});

afterAll(async () => {
  await close();
});

describe("createGroupAction", () => {
  it("starts nothing after too many groups in a day", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await createGroupAction(null, form({ name: "Bole Lions", kind: "team", area: "Bole" }))).toMatchObject({ error: "Wait", values: { name: "Bole Lions" } });
    expect(refusedByLimit).toHaveBeenCalledWith("newGroup", { account: expect.any(String) });
    expect(await db.select().from(groups)).toEqual([]);
  });

  it("starts no group while an admin views Meda as the person (MED-50)", async () => {
    blockedWhileViewingAs.mockResolvedValueOnce("Viewing");
    expect(await createGroupAction(null, form({ name: "Bole Lions", kind: "team", area: "Bole" }))).toEqual({ error: "Viewing", values: { name: "Bole Lions", kind: "team", area: "Bole" } });
    expect(await db.select().from(groups)).toEqual([]);
  });

  it("starts the group and opens it", async () => {
    await expect(createGroupAction(null, form({ name: "Bole Lions", kind: "team", area: "Bole" }))).rejects.toThrow(
      /^redirect:\/my-groups\//,
    );
    const id = String(redirect.mock.calls[0][0]).split("/").pop() ?? "";
    expect(await getGroupForMember(db, { groupId: id, userId: "user-me" })).toMatchObject({
      name: "Bole Lions",
      role: "organizer",
    });
  });

  it("returns the error and what was typed, and saves nothing", async () => {
    const state = await createGroupAction(null, form({ name: "Bole Lions", kind: "", area: "Bole" }));
    expect(state).toEqual({
      error: "Choose what kind of group it is.",
      field: "kind",
      values: { name: "Bole Lions", kind: "", area: "Bole" },
    });
    expect(await db.select().from(groups)).toEqual([]);
  });

  it("sends a signed-out person to sign in before reading the form", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(createGroupAction(null, form({ name: "x", kind: "team" }))).rejects.toThrow("redirect:/auth/sign-in");
    expect(await db.select().from(groups)).toEqual([]);
  });
});

it("shows that a name is taken, keeping what was typed (issue #77)", async () => {
  await expect(createGroupAction(null, form({ name: "Lions", kind: "team", area: "Bole" }))).rejects.toThrow(/^redirect:/);
  const state = await createGroupAction(null, form({ name: " lions ", kind: "team", area: "Kirkos" }));
  expect(state).toEqual({ error: "That name is taken. Try another.", values: { name: " lions ", kind: "team", area: "Kirkos" } });
  expect(await db.select().from(groups)).toHaveLength(1);
});

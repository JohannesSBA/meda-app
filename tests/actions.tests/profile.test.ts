// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { findProfilePicture, saveProfilePicture } from "@/lib/profile/picture-queries";

let db: Database;
let close: () => Promise<void>;
const signedInUser = vi.fn();
const setAccountImage = vi.fn();
const reportError = vi.fn();
const refresh = vi.fn();
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/organizations/workspace", () => ({ loadMembership: async () => null }));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
/** Set to act as an admin viewing Meda as this person (issue #80). */
const blockedWhileViewingAs = vi.hoisted(() => vi.fn<() => Promise<string | null>>(async () => null));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/auth/account-settings", () => ({ setAccountImage }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, reportError }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { removeProfilePictureAction, uploadProfilePictureAction } = await import("@/app/(app)/profile/actions");

const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 9, 9]);

function withPicture(bytes: Uint8Array<ArrayBuffer>): FormData {
  const formData = new FormData();
  formData.set("picture", new Blob([bytes]), "picture");
  return formData;
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "user-me");
});

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe", email: "abebe@example.com" });
  setAccountImage.mockResolvedValue({ ok: true });
});

afterAll(async () => {
  await close();
});

describe("uploadProfilePictureAction", () => {
  it("saves no picture after too many uploads", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await uploadProfilePictureAction(null, withPicture(WEBP))).toEqual({ error: "Wait" });
    expect(refusedByLimit).toHaveBeenCalledWith("uploadPicture", { account: expect.any(String) }, { isPartner: false });
    expect(setAccountImage).not.toHaveBeenCalled();
  });

  it("changes no picture while an admin views Meda as the person (MED-50)", async () => {
    blockedWhileViewingAs.mockResolvedValueOnce("Viewing").mockResolvedValueOnce("Viewing");
    expect(await uploadProfilePictureAction(null, withPicture(WEBP))).toEqual({ error: "Viewing" });
    expect(await removeProfilePictureAction()).toEqual({ error: "Viewing" });
    expect(setAccountImage).not.toHaveBeenCalled();
  });

  it("stores the picture, points the account at it and refreshes the page", async () => {
    expect(await uploadProfilePictureAction(null, withPicture(WEBP))).toEqual({ notice: "Picture saved." });

    const saved = await findProfilePicture(db, "user-me");
    expect(saved?.contentType).toBe("image/webp");
    expect(setAccountImage).toHaveBeenCalledWith(`/api/profile-pictures/user-me?v=${saved?.updatedAt.getTime()}`);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("refuses a file that isn't a picture without saving anything", async () => {
    expect(await uploadProfilePictureAction(null, withPicture(new TextEncoder().encode("<svg/>")))).toEqual({
      error: "That file isn't a JPEG, PNG or WebP picture.",
    });
    expect(await uploadProfilePictureAction(null, new FormData())).toEqual({ error: "Choose a picture first." });
    expect(setAccountImage).not.toHaveBeenCalled();
  });

  it("reports a failure and says it didn't work", async () => {
    setAccountImage.mockResolvedValue({ ok: false, code: "INTERNAL", status: 500 });
    expect(await uploadProfilePictureAction(null, withPicture(WEBP))).toEqual({
      error: "We couldn't save your picture. Try again in a moment.",
    });
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ userId: "user-me" }));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("sends a signed-out person to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(uploadProfilePictureAction(null, withPicture(WEBP))).rejects.toThrow("redirect:/auth/sign-in");
  });
});

describe("removeProfilePictureAction", () => {
  it("clears the account picture, then deletes the stored one", async () => {
    await saveProfilePicture(db, { userId: "user-me", contentType: "image/webp", data: WEBP, now: new Date() });
    expect(await removeProfilePictureAction()).toEqual({ notice: "Picture removed." });
    expect(setAccountImage).toHaveBeenCalledWith(null);
    expect(await findProfilePicture(db, "user-me")).toBeNull();
  });

  it("keeps the stored picture when the account can't be changed", async () => {
    await saveProfilePicture(db, { userId: "user-me", contentType: "image/webp", data: WEBP, now: new Date() });
    setAccountImage.mockResolvedValue({ ok: false, status: 500 });
    expect(await removeProfilePictureAction()).toEqual({ error: "We couldn't save your picture. Try again in a moment." });
    expect(await findProfilePicture(db, "user-me")).not.toBeNull();
  });
});

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const service = { uploadPicture: vi.fn(), removePicture: vi.fn(), makeCover: vi.fn() };
const refresh = vi.fn();
/** Set to act as an admin viewing Meda as this person (issue #80). */
const blockedWhileViewingAs = vi.hoisted(() => vi.fn<() => Promise<string | null>>(async () => null));
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/organizations/workspace", () => ({ loadMembership: async () => null }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/pictures/service", () => service);
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const actions = await import("@/app/(app)/_actions/pictures");
const EVENT = { kind: "event" as const, id: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d" };

function form(values: Record<string, string | Blob> = {}): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "host", name: "Abebe", email: "a@example.com" });
});

describe("picture actions", () => {
  it("store nothing after too many uploads in an hour", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await actions.uploadPictureAction(EVENT, null, form({ picture: new Blob(["x"]) }))).toEqual({ error: "Wait" });
    expect(refusedByLimit).toHaveBeenCalledWith("uploadPicture", { account: expect.any(String) }, { isPartner: false });
    expect(service.uploadPicture).not.toHaveBeenCalled();
  });

  it("change nothing while an admin views Meda as the person (MED-50)", async () => {
    blockedWhileViewingAs.mockResolvedValue("Viewing");
    for (const action of Object.values(actions)) expect(await action(EVENT, null, form({ pictureId: "p" }))).toEqual({ error: "Viewing" });
    for (const fn of Object.values(service)) expect(fn).not.toHaveBeenCalled();
    blockedWhileViewingAs.mockResolvedValue(null);
  });

  it("send signed-out people to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(actions.uploadPictureAction(EVENT, null, form())).rejects.toThrow("redirect:/auth/sign-in");
    expect(service.uploadPicture).not.toHaveBeenCalled();
  });

  it("uploads the sent picture for the bound event and refreshes the page", async () => {
    service.uploadPicture.mockResolvedValue({ ok: true, isCover: true });
    const result = await actions.uploadPictureAction(EVENT, null, form({ picture: new Blob([new Uint8Array([1, 2])]) }));
    expect(result).toEqual({ notice: "Picture added." });
    const call = service.uploadPicture.mock.calls[0][0];
    expect(call).toMatchObject({ owner: EVENT, userId: "host" });
    expect([...call.data]).toEqual([1, 2]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("explains refusals in the reader's language and changes nothing", async () => {
    service.uploadPicture.mockResolvedValue({ ok: false, reason: "full" });
    expect(await actions.uploadPictureAction(EVENT, null, form({ picture: new Blob(["x"]) }))).toEqual({
      error: "This gallery already has 6 pictures. Remove one first.",
    });
    expect(await actions.uploadPictureAction(EVENT, null, form())).toEqual({ error: "Choose a picture first." });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refuses an owner that was tampered with on the way", async () => {
    const forged = { kind: "profile", id: EVENT.id } as unknown as typeof EVENT;
    expect(await actions.removePictureAction(forged, null, form({ pictureId: "p" }))).toEqual({
      error: "Only the host or the group's organizers can change these pictures.",
    });
    expect(service.removePicture).not.toHaveBeenCalled();
  });

  it("removes a picture and moves the cover", async () => {
    service.removePicture.mockResolvedValue({ ok: true });
    service.makeCover.mockResolvedValue({ ok: false, reason: "no-picture" });
    expect(await actions.removePictureAction(EVENT, null, form({ pictureId: "p1" }))).toEqual({ notice: "Picture removed." });
    expect(service.removePicture).toHaveBeenCalledWith({ owner: EVENT, userId: "host", pictureId: "p1" });
    expect(await actions.makeCoverAction(EVENT, null, form({ pictureId: "p2" }))).toEqual({ error: "That picture is already gone. Reload the page." });
  });
});

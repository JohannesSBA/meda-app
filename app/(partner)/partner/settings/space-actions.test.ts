// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const refresh = vi.fn();
const pitches = { addPitch: vi.fn(), renamePitch: vi.fn(), retirePitch: vi.fn(), restorePitch: vi.fn() };
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/organizations/workspace", () => pitches);
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { addSpaceAction, renameSpaceAction, restoreSpaceAction, retireSpaceAction } = await import("@/app/(partner)/partner/settings/space-actions");

function form(name: string): FormData {
  const data = new FormData();
  data.set("name", name);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "owner" });
  blocked.mockResolvedValue(null);
  for (const change of Object.values(pitches)) change.mockResolvedValue({ ok: true });
});

it("changes the list as the signed-in person", async () => {
  expect(await addSpaceAction(null, form("  Near  pitch "))).toEqual({ notice: "Near pitch added." });
  expect(pitches.addPitch).toHaveBeenCalledWith({ ownerId: "owner", name: "Near pitch" });
  expect(await renameSpaceAction("p1", null, form("Far"))).toEqual({ notice: "Renamed." });
  expect(pitches.renamePitch).toHaveBeenCalledWith({ ownerId: "owner", spaceId: "p1", name: "Far" });
  expect(await retireSpaceAction("p1")).toEqual({ notice: "Retired." });
  expect(pitches.retirePitch).toHaveBeenCalledWith({ ownerId: "owner", spaceId: "p1", now: expect.any(Date) });
  expect(await restoreSpaceAction("p1")).toEqual({ notice: "Back in use." });
  expect(refresh).toHaveBeenCalledTimes(4);
});

it("says why it was refused, and keeps the name that was typed", async () => {
  expect(await addSpaceAction(null, form(" "))).toEqual({ error: "Enter a name.", name: " ", field: "name" });
  expect(pitches.addPitch).not.toHaveBeenCalled();
  pitches.addPitch.mockResolvedValue({ ok: false, reason: "name-used" });
  expect(await addSpaceAction(null, form("Near"))).toEqual({ error: expect.stringContaining("already have one"), name: "Near" });
  pitches.retirePitch.mockResolvedValueOnce({ ok: false, reason: "in-use", upcoming: 1 }).mockResolvedValueOnce({ ok: false, reason: "in-use", upcoming: 3 });
  expect(await retireSpaceAction("p1")).toEqual({ error: "1 event is still coming up there. Move or cancel it first." });
  expect(await retireSpaceAction("p1")).toEqual({ error: "3 events are still coming up there. Move or cancel them first." });
  expect(refresh).not.toHaveBeenCalled();
});

it("does nothing for an admin viewing as the owner, or a visitor", async () => {
  blocked.mockResolvedValue("Not while viewing as someone");
  const refused = { error: "Not while viewing as someone" };
  expect(await addSpaceAction(null, form("Near"))).toEqual({ ...refused, name: "Near" });
  expect(await renameSpaceAction("p1", null, form("Near"))).toMatchObject(refused);
  expect(await retireSpaceAction("p1")).toEqual(refused);
  expect(await restoreSpaceAction("p1")).toEqual(refused);
  signedInUser.mockResolvedValue(null);
  await expect(addSpaceAction(null, form("Near"))).rejects.toThrow("redirected to /auth/sign-in");
  for (const change of Object.values(pitches)) expect(change).not.toHaveBeenCalled();
});

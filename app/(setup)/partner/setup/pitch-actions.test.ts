// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const refresh = vi.fn();
const pitches = { addPitchLike: vi.fn(), savePitch: vi.fn() };
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/organizations/workspace", () => pitches);
const leaveIfSetupIsOff = vi.fn();
vi.mock("@/lib/organizations/setup-service", () => ({ leaveIfSetupIsOff }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { addPitchLikeAction, savePitchAction } = await import("@/app/(setup)/partner/setup/pitch-actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "owner" });
  blocked.mockResolvedValue(null);
  for (const change of Object.values(pitches)) change.mockResolvedValue({ ok: true });
});

describe("adding pitches in the setup wizard (MED-77)", () => {
  it("saves the name, price and hours together, then shows the list", async () => {
    const typed = form({ name: " Near  pitch ", rate: "1500", "opens-1": "08:00", "closes-1": "22:00" });
    const setup = { hourlyRateSantim: 150_000, hours: [{ weekday: 1, opensMinute: 480, closesMinute: 1320 }] };
    for (const spaceId of [null, "p1"]) {
      await expect(savePitchAction(spaceId, null, typed)).rejects.toThrow(/redirected to \/partner\/setup\/pitches$/);
      expect(pitches.savePitch).toHaveBeenLastCalledWith({ ownerId: "owner", spaceId, name: "Near pitch", setup });
    }
  });

  it("says everything that needs fixing at once", async () => {
    expect(await savePitchAction(null, null, form({ rate: "free", "opens-1": "08:00" }))).toMatchObject({ fieldErrors: { name: "Enter a name.", rate: expect.stringContaining("above 0") }, hours: { 1: "half" } });
    expect(pitches.savePitch).not.toHaveBeenCalled();
    pitches.savePitch.mockResolvedValueOnce({ ok: false, reason: "name-used" }).mockResolvedValueOnce({ ok: false, reason: "too-many" });
    expect(await savePitchAction(null, null, form({ name: "Near" }))).toMatchObject({ fieldErrors: { name: expect.stringContaining("already have one") } });
    expect(await savePitchAction(null, null, form({ name: "Near" }))).toEqual({ error: expect.stringContaining("as many as") });
  });

  it("adds another like one, by name", async () => {
    expect(await addPitchLikeAction("p1", null, form({ name: "Far" }))).toEqual({ notice: "Far added." });
    expect(pitches.addPitchLike).toHaveBeenCalledWith({ ownerId: "owner", spaceId: "p1", name: "Far" });
    expect(refresh).toHaveBeenCalledOnce();
    expect(await addPitchLikeAction("p1", null, form({ name: " " }))).toEqual({ error: "Enter a name.", field: "name", name: " " });
    pitches.addPitchLike.mockResolvedValueOnce({ ok: false, reason: "name-used" }).mockResolvedValueOnce({ ok: false, reason: "gone" });
    expect(await addPitchLikeAction("p1", null, form({ name: "Far" }))).toMatchObject({ field: "name", name: "Far" });
    expect(await addPitchLikeAction("p1", null, form({ name: "Far" }))).toEqual({ error: expect.stringContaining("couldn't find"), name: "Far" });
  });

  it("saves nothing once the wizard was turned off, also from a form that was already open", async () => {
    leaveIfSetupIsOff.mockRejectedValue(new Error("redirected to /partner"));
    for (const run of [() => savePitchAction(null, null, form({ name: "Far" })), () => addPitchLikeAction("p1", null, form({ name: "Far" }))]) await expect(run()).rejects.toThrow("redirected to /partner");
    for (const change of Object.values(pitches)) expect(change).not.toHaveBeenCalled();
  });

  it("changes nothing for a visitor or an admin viewing as the owner", async () => {
    const each = [() => savePitchAction(null, null, form({ name: "Far" })), () => addPitchLikeAction("p1", null, form({ name: "Far" }))];
    blocked.mockResolvedValue("Viewing as someone.");
    for (const run of each) expect(await run()).toMatchObject({ error: "Viewing as someone." });
    signedInUser.mockResolvedValue(null);
    for (const run of each) await expect(run()).rejects.toThrow("redirected to /auth/sign-in");
    for (const change of Object.values(pitches)) expect(change).not.toHaveBeenCalled();
  });
});

// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const refresh = vi.fn();
const changes = { changePitchSetup: vi.fn(), closePitch: vi.fn(), reopenPitch: vi.fn(), changeVenuePlace: vi.fn() };
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/organizations/workspace", () => changes);
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { addClosureAction, removeClosureAction, savePlaceAction, saveSetupAction } = await import("@/app/(partner)/partner/settings/setup-actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const closure = { reason: "New turf", fromDate: "2099-01-01", fromTime: "08:00", toDate: "2099-01-02", toTime: "08:00" };
const place = { area: "Bole", latitude: "8.99", longitude: "38.78" };

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "owner" });
  blocked.mockResolvedValue(null);
  for (const change of Object.values(changes)) change.mockResolvedValue({ ok: true });
});

it("saves as the signed-in person", async () => {
  expect(await saveSetupAction("p1", null, form({ rate: "1500" }))).toEqual({ notice: "Saved." });
  expect(changes.changePitchSetup).toHaveBeenCalledWith({ ownerId: "owner", spaceId: "p1", setup: { hourlyRateSantim: 150_000, hours: [] } });
  expect(await addClosureAction("p1", null, form(closure))).toEqual({ notice: "The pitch is closed for that time." });
  expect(await removeClosureAction("p1", "c1")).toEqual({ notice: "Removed." });
  expect(changes.reopenPitch).toHaveBeenCalledWith({ ownerId: "owner", spaceId: "p1", closureId: "c1" });
  expect(await savePlaceAction(null, form(place))).toEqual({ notice: "Saved." });
  expect(refresh).toHaveBeenCalledTimes(4);
});

it("says what is wrong and keeps what was typed, without saving", async () => {
  expect(await saveSetupAction("p1", null, form({ rate: "free" }))).toMatchObject({ error: expect.stringContaining("above 0"), field: "rate", values: { rate: "free" } });
  expect(await saveSetupAction("p1", null, form({ "opens-1": "08:00" }))).toMatchObject({ error: "Check the marked times.", errors: { hours: { 1: "half" } } });
  expect(await addClosureAction("p1", null, form({ ...closure, reason: "" }))).toMatchObject({ error: "Say what the closure is for.", field: "reason", values: { toDate: "2099-01-02" } });
  expect(await savePlaceAction(null, form({ area: "Bole" }))).toMatchObject({ errors: { pin: "Drop a pin on the map." }, values: { area: "Bole" } });
  for (const change of Object.values(changes)) expect(change).not.toHaveBeenCalled();
});

it("names what is in the way of a closure", async () => {
  changes.closePitch.mockResolvedValue({ ok: false, reason: "taken", by: { title: "Office league", startsAt: new Date("2099-01-01T15:00:00Z"), durationMinutes: 90 } });
  expect(await addClosureAction("p1", null, form(closure))).toMatchObject({ error: expect.stringMatching(/^Office league is on the pitch then: Thu, Jan 1, 6:00/), values: closure });
  expect(refresh).not.toHaveBeenCalled();
});

it("does nothing for an admin viewing as the owner, or a visitor", async () => {
  blocked.mockResolvedValue("Not while viewing as someone");
  const run = [() => saveSetupAction("p1", null, form({})), () => addClosureAction("p1", null, form(closure)), () => removeClosureAction("p1", "c1"), () => savePlaceAction(null, form(place))];
  for (const action of run) expect(await action()).toEqual({ error: "Not while viewing as someone" });
  signedInUser.mockResolvedValue(null);
  for (const action of run) await expect(action()).rejects.toThrow("redirected to /auth/sign-in");
  for (const change of Object.values(changes)) expect(change).not.toHaveBeenCalled();
});

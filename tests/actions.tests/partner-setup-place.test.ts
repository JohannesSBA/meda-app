// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const leaveIfSetupIsOff = vi.fn();
const goOnFromStep = vi.fn();
const changeVenuePlace = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/organizations/setup-service", () => ({ goOnFromStep, leaveIfSetupIsOff }));
vi.mock("@/lib/organizations/workspace", () => ({ changeVenuePlace }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { savePlaceStepAction } = await import("@/app/(setup)/partner/setup/place-actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}
const place = { area: "Bole", latitude: "8.99", longitude: "38.78" };

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "owner" });
  blocked.mockResolvedValue(null);
  changeVenuePlace.mockResolvedValue({ ok: true });
  goOnFromStep.mockResolvedValue({ ok: true, next: "team" });
});

it("saves where the venue is and goes on (MED-78)", async () => {
  await expect(savePlaceStepAction(null, form(place))).rejects.toThrow(/redirected to \/partner\/setup\/team$/);
  expect(changeVenuePlace).toHaveBeenCalledWith({ ownerId: "owner", place: { area: "Bole", latitude: 8.99, longitude: 38.78 } });
});

it("keeps what was typed when something is missing or refused", async () => {
  expect(await savePlaceStepAction(null, form({ area: "Bole" }))).toMatchObject({ errors: { pin: "Drop a pin on the map." }, values: { area: "Bole" } });
  expect(changeVenuePlace).not.toHaveBeenCalled();
  changeVenuePlace.mockResolvedValue({ ok: false });
  expect(await savePlaceStepAction(null, form(place))).toEqual({ error: "Only the owner can do that.", values: place });
});

it("saves nothing for a visitor, an admin viewing as the owner, or once the wizard is off", async () => {
  leaveIfSetupIsOff.mockRejectedValueOnce(new Error("redirected to /partner"));
  await expect(savePlaceStepAction(null, form(place))).rejects.toThrow("redirected to /partner");
  blocked.mockResolvedValue("Viewing as someone.");
  expect(await savePlaceStepAction(null, form(place))).toEqual({ error: "Viewing as someone." });
  signedInUser.mockResolvedValue(null);
  await expect(savePlaceStepAction(null, form(place))).rejects.toThrow("redirected to /auth/sign-in");
  expect(changeVenuePlace).not.toHaveBeenCalled();
});

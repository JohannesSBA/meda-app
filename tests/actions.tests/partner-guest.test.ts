import { beforeEach, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const refresh = vi.fn();
const service = { editGuest: vi.fn(), eraseGuest: vi.fn() };
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/organizations/workspace", () => service);

const { editGuestAction, eraseGuestAction } = await import("@/app/(partner)/partner/guests/[guestId]/actions");

const typed = { name: "Kebede", phone: "0911 23 45 67", email: "", notes: "" };
const values = { ...typed, spots: "" };
function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "staff" });
  blocked.mockResolvedValue(null);
});

it("saves the details as the signed-in person", async () => {
  service.editGuest.mockResolvedValue({ ok: true });
  expect(await editGuestAction("c1", null, form(typed))).toEqual({ notice: "Saved." });
  expect(service.editGuest).toHaveBeenCalledWith({ contactId: "c1", actorId: "staff", contact: { name: "Kebede", phone: "+251911234567", email: null, notes: null }, now: expect.any(Date) });
  expect(refresh).toHaveBeenCalledOnce();
});

it("keeps what was typed and says why it was refused", async () => {
  expect(await editGuestAction("c1", null, form({ ...typed, name: " " }))).toEqual({ error: "Check the marked fields.", errors: { name: true }, values: { ...values, name: " " } });
  expect(service.editGuest).not.toHaveBeenCalled();
  service.editGuest.mockResolvedValue({ ok: false, reason: "phone-taken" });
  expect(await editGuestAction("c1", null, form(typed))).toEqual({ error: "Another of your guests has this phone number.", errors: {}, values });
  expect(refresh).not.toHaveBeenCalled();
});

it("erases the details, once", async () => {
  service.eraseGuest.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "gone" });
  expect(await eraseGuestAction("c1")).toBeNull();
  expect(service.eraseGuest).toHaveBeenCalledWith({ contactId: "c1", actorId: "staff", now: expect.any(Date) });
  expect(refresh).toHaveBeenCalledOnce();
  expect(await eraseGuestAction("c1")).toEqual({ error: "This guest's details were already erased." });
});

it("does nothing for an admin viewing as the partner, or a visitor", async () => {
  blocked.mockResolvedValue("Not while viewing as someone");
  expect(await editGuestAction("c1", null, form(typed))).toMatchObject({ error: "Not while viewing as someone" });
  expect(await eraseGuestAction("c1")).toEqual({ error: "Not while viewing as someone" });
  signedInUser.mockResolvedValue(null);
  await expect(eraseGuestAction("c1")).rejects.toThrow("redirected to /auth/sign-in");
  await expect(editGuestAction("c1", null, form(typed))).rejects.toThrow("redirected to /auth/sign-in");
  expect(service.editGuest).not.toHaveBeenCalled();
  expect(service.eraseGuest).not.toHaveBeenCalled();
});

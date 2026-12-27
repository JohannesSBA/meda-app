// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const refresh = vi.fn();
const refusedByLimit = vi.fn();
const changes = { bookPitch: vi.fn(), changePitchBooking: vi.fn(), cancelPitchBooking: vi.fn() };
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/bookings/service", () => changes);
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { bookPitchAction, cancelPitchBookingAction, changePitchBookingAction } = await import("@/app/(partner)/partner/bookings/pitch-actions");

const NOW = new Date("2026-12-22T12:00:00Z");
const VALUES = { spaceId: "00000000-0000-4000-8000-000000000005", date: "2026-12-25", time: "18:00", minutes: "60", price: "1500", name: "Kebede", phone: "", method: "cash", paid: "500" };
const rental = { spaceId: VALUES.spaceId, startsAt: new Date("2026-12-25T15:00:00Z"), durationMinutes: 60, priceSantim: 150_000 };

function form(values: Record<string, string> = VALUES): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const change = (values: Record<string, string> = VALUES) => changePitchBookingAction("e1", rental.startsAt.toISOString(), null, form(values));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  signedInUser.mockResolvedValue({ id: "staff" });
  blocked.mockResolvedValue(null);
  refusedByLimit.mockResolvedValue(null);
  changes.bookPitch.mockResolvedValue({ ok: true, eventId: "e1" });
  changes.changePitchBooking.mockResolvedValue({ ok: true });
  changes.cancelPitchBooking.mockResolvedValue({ ok: true });
});

it("books as the signed-in person and opens the booking", async () => {
  await expect(bookPitchAction(null, form())).rejects.toThrow("redirected to /partner/events/e1");
  expect(changes.bookPitch).toHaveBeenCalledWith({ actorId: "staff", rental, contact: { name: "Kebede", phone: null, email: null, notes: null }, payment: { method: "cash", amountSantim: 50_000 }, now: NOW, locale: "en" });
  expect(refusedByLimit).toHaveBeenCalledWith("bookByHand", { account: "staff" });
});

it("changes and cancels, once they confirm", async () => {
  expect(await change()).toEqual({ notice: "Saved." });
  expect(changes.changePitchBooking).toHaveBeenCalledWith({ eventId: "e1", actorId: "staff", rental, now: NOW, locale: "en" });
  expect(await cancelPitchBookingAction("e1", null, form({}))).toEqual({ error: "Tick the box to confirm." });
  expect(changes.cancelPitchBooking).not.toHaveBeenCalled();
  expect(await cancelPitchBookingAction("e1", null, form({ confirm: "yes" }))).toBeNull();
  expect(refresh).toHaveBeenCalledTimes(2);
});

it("says what is wrong, and keeps what was typed", async () => {
  expect(await bookPitchAction(null, form({ ...VALUES, name: "" }))).toEqual({ error: "Check the marked fields.", errors: { name: true }, values: { ...VALUES, name: "" } });
  expect(await change({ ...VALUES, price: "x" })).toMatchObject({ errors: { price: "invalid" } });
  expect(changes.bookPitch).not.toHaveBeenCalled();
  changes.bookPitch.mockResolvedValue({ ok: false, reason: "space-taken", message: "Near pitch is taken." });
  expect(await bookPitchAction(null, form())).toMatchObject({ error: "Near pitch is taken.", values: VALUES });
  changes.bookPitch.mockResolvedValue({ ok: false, reason: "no-place" });
  expect(await bookPitchAction(null, form())).toMatchObject({ error: "Set where your venue is in Settings first." });
  changes.changePitchBooking.mockResolvedValue({ ok: false, reason: "below-paid", paidSantim: 50_000 });
  expect(await change()).toMatchObject({ error: expect.stringMatching(/^They already paid 500/) });
  changes.cancelPitchBooking.mockResolvedValue({ ok: false, reason: "cancelled" });
  expect(await cancelPitchBookingAction("e1", null, form({ confirm: "yes" }))).toEqual({ error: "This booking is already cancelled." });
});

it("changes nothing past the limit, while an admin is viewing, or signed out", async () => {
  refusedByLimit.mockResolvedValue("Too many.");
  expect(await bookPitchAction(null, form())).toMatchObject({ error: "Too many.", values: VALUES });
  blocked.mockResolvedValue("Off while viewing.");
  expect(await bookPitchAction(null, form())).toMatchObject({ error: "Off while viewing." });
  expect(await change()).toMatchObject({ error: "Off while viewing." });
  expect(await cancelPitchBookingAction("e1", null, form({ confirm: "yes" }))).toEqual({ error: "Off while viewing." });
  signedInUser.mockResolvedValue(null);
  await expect(bookPitchAction(null, form())).rejects.toThrow("redirected to /auth/sign-in");
  for (const call of Object.values(changes)) expect(call).not.toHaveBeenCalled();
});

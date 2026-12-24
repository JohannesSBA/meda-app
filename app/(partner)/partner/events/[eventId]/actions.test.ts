// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const refresh = vi.fn();
const changeEventNote = vi.fn();
const service = { bookByHand: vi.fn(), changeByHand: vi.fn(), cancelByHand: vi.fn(), markPaid: vi.fn(), undoPaid: vi.fn() };
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/bookings/service", () => service);
vi.mock("@/lib/organizations/workspace", () => ({ changeEventNote }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { addBookingAction, cancelBookingAction, changeSpotsAction, markPaidAction, saveNoteAction, undoPaidAction } = await import("@/app/(partner)/partner/events/[eventId]/actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "staff" });
  blocked.mockResolvedValue(null);
});

describe("adding a booking", () => {
  const typed = { name: "Kebede", phone: "0911 23 45 67", spots: "2", email: "", notes: "" };

  it("books as the signed-in person and names the guest as saved", async () => {
    service.bookByHand.mockResolvedValue({ ok: true, name: "Kebede Worku" });
    expect(await addBookingAction("e1", null, form(typed))).toEqual({ notice: "Kebede Worku is booked for 2 spots." });
    expect(service.bookByHand).toHaveBeenCalledWith({ eventId: "e1", actorId: "staff", contact: { name: "Kebede", phone: "+251911234567", email: null, notes: null }, spots: 2, now: expect.any(Date) });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("adds nothing after too many in an hour", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await addBookingAction("e1", null, form(typed))).toEqual({ error: "Wait", errors: {}, values: typed });
    expect(refusedByLimit).toHaveBeenCalledWith("bookByHand", { account: "staff" });
    expect(service.bookByHand).not.toHaveBeenCalled();
  });

  it("keeps what was typed and says why it was refused", async () => {
    expect(await addBookingAction("e1", null, form({ ...typed, phone: "12" }))).toEqual({ error: "Check the marked fields.", errors: { phone: true }, values: { ...typed, phone: "12" } });
    expect(service.bookByHand).not.toHaveBeenCalled();
    service.bookByHand.mockResolvedValueOnce({ ok: false, reason: "not-enough-spots", spotsLeft: 1 }).mockResolvedValueOnce({ ok: false, reason: "already-booked" });
    expect(await addBookingAction("e1", null, form(typed))).toEqual({ error: "Only 1 spot is left.", errors: {}, values: typed });
    expect(await addBookingAction("e1", null, form(typed))).toMatchObject({ error: expect.stringContaining("already has a booking") });
    expect(refresh).not.toHaveBeenCalled();
  });
});

it("changes the spots of a booking, and cancels it", async () => {
  service.changeByHand.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "ended" });
  service.cancelByHand.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "checked-in" });
  expect(await changeSpotsAction("e1", "b1", null, form({ spots: "4" }))).toEqual({ notice: "Saved." });
  expect(service.changeByHand).toHaveBeenCalledWith({ eventId: "e1", bookingId: "b1", actorId: "staff", spots: 4, now: expect.any(Date) });
  expect(await changeSpotsAction("e1", "b1", null, form({ spots: "4" }))).toEqual({ error: "This event has ended, so its bookings can't change." });
  expect(await changeSpotsAction("e1", "b1", null, form({ spots: "none" }))).toEqual({ error: "Enter a whole number, at least 1.", field: "spots" });
  expect(await cancelBookingAction("e1", "b1")).toBeNull();
  expect(service.cancelByHand).toHaveBeenCalledWith({ eventId: "e1", bookingId: "b1", actorId: "staff", now: expect.any(Date) });
  expect(await cancelBookingAction("e1", "b1")).toMatchObject({ error: expect.stringContaining("already checked in") });
});

describe("the team's note (MED-57)", () => {
  const seen = "2026-12-20T09:00:00.000Z";

  it("saves it as the signed-in person, with the version they started from", async () => {
    changeEventNote.mockResolvedValue({ ok: true });
    expect(await saveNoteAction("e1", null, form({ body: " Far pitch\r\nBring bibs ", seen }))).toEqual({ notice: "Notes saved." });
    expect(changeEventNote).toHaveBeenCalledWith({ eventId: "e1", actorId: "staff", body: "Far pitch\nBring bibs", seen: new Date(seen), now: expect.any(Date) });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps what was typed when it is refused, and shows a colleague's newer note", async () => {
    const long = "x".repeat(2001);
    expect(await saveNoteAction("e1", null, form({ body: long, seen: "" }))).toEqual({ error: "Keep it to 2000 characters or fewer.", body: long, seen: "", field: "body" });
    expect(changeEventNote).not.toHaveBeenCalled();
    const newer = new Date("2026-12-21T09:00:00Z");
    changeEventNote.mockResolvedValueOnce({ ok: false, reason: "changed", current: { body: "Theirs", updatedAt: newer } }).mockResolvedValueOnce({ ok: false, reason: "changed", current: null });
    // Saving again starts from the newer note, so it replaces that one.
    expect(await saveNoteAction("e1", null, form({ body: "Mine", seen }))).toEqual({ error: expect.stringContaining("Someone else changed"), body: "Mine", seen: newer.toISOString(), current: "Theirs" });
    expect(await saveNoteAction("e1", null, form({ body: "Mine", seen }))).toMatchObject({ seen: "", current: null });
    expect(refresh).not.toHaveBeenCalled();
  });
});

it("does nothing for an admin viewing as the partner, or a visitor", async () => {
  blocked.mockResolvedValue("Not while viewing as someone");
  const refused = { error: "Not while viewing as someone" };
  expect(await addBookingAction("e1", null, form({ name: "K" }))).toMatchObject(refused);
  expect(await changeSpotsAction("e1", "b1", null, form({ spots: "4" }))).toEqual(refused);
  expect(await cancelBookingAction("e1", "b1")).toEqual(refused);
  expect(await saveNoteAction("e1", null, form({ body: "Hi" }))).toEqual({ ...refused, body: "Hi", seen: "" });
  expect(changeEventNote).not.toHaveBeenCalled();
  signedInUser.mockResolvedValue(null);
  await expect(cancelBookingAction("e1", "b1")).rejects.toThrow("redirected to /auth/sign-in");
  for (const change of Object.values(service)) expect(change).not.toHaveBeenCalled();
});

it("records a payment made directly and takes it back, or says why not (MED-35)", async () => {
  const typed = form({ amountEtb: " 150.50 ", method: "mobile_money" });
  service.markPaid.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "too-much" });
  expect(await markPaidAction("e1", "b1", null, typed)).toBeNull();
  expect(service.markPaid).toHaveBeenCalledWith({ eventId: "e1", bookingId: "b1", actorId: "staff", payment: { method: "mobile_money", amountSantim: 15_050 }, now: expect.any(Date) });
  expect(refresh).toHaveBeenCalledOnce();
  expect(await markPaidAction("e1", "b1", null, typed)).toEqual({ error: "That's more than this booking costs." });
  for (const wrong of [{ amountEtb: "0", method: "cash" }, { amountEtb: "lots", method: "cash" }, { amountEtb: "150", method: "card" }]) {
    expect(await markPaidAction("e1", "b1", null, form(wrong))).toEqual({ error: expect.stringContaining("Enter an amount in ETB"), field: "amountEtb" });
  }
  service.undoPaid.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "already-undone" });
  expect(await undoPaidAction("e1", "p1")).toBeNull();
  expect(await undoPaidAction("e1", "p1")).toEqual({ error: "This payment was already undone." });
  blocked.mockResolvedValue("Viewing as someone");
  expect(await markPaidAction("e1", "b1", null, typed)).toEqual({ error: "Viewing as someone" });
  expect(await undoPaidAction("e1", "p1")).toEqual({ error: "Viewing as someone" });
  expect(service.markPaid).toHaveBeenCalledTimes(2);
  expect(service.undoPaid).toHaveBeenCalledTimes(2);
});

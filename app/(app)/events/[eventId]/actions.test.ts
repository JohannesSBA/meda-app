// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const bookSpots = vi.fn();
const cancelMyBooking = vi.fn();
const refresh = vi.fn();
const payForBooking = vi.fn();
const reportEvent = vi.fn();
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/payments/service", () => ({ payForBooking }));
vi.mock("@/lib/reports/service", () => ({ reportEvent }));
/** Set to an admin's id to act as if that admin were viewing Meda as the person (issue #80). */
const viewing = vi.hoisted(() => ({ by: null as string | null }));
vi.mock("@/lib/auth/server", () => ({
  getSignedInUser: signedInUser,
  getSignedInSession: async () => {
    const user = await signedInUser();
    return user ? { user, impersonatedBy: viewing.by } : null;
  },
  SIGN_IN_PATH: "/auth/sign-in",
}));
vi.mock("@/lib/bookings/service", () => ({ bookSpots, cancelMyBooking }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { bookSpotsAction, cancelBookingAction, payBookingAction, reportEventAction } = await import("@/app/(app)/events/[eventId]/actions");

const eventId = "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab";
function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  viewing.by = null;
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "guest", name: "Tirunesh", email: "t@example.com" });
});

describe("bookSpotsAction", () => {
  it("books nothing and opens no checkout after too many tries", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait").mockResolvedValueOnce("Wait");
    expect(await bookSpotsAction({ error: null }, form({ eventId, spots: "2" }))).toEqual({ error: "Wait" });
    expect(await payBookingAction({ error: null }, form({ eventId }))).toEqual({ error: "Wait" });
    expect(refusedByLimit.mock.calls).toEqual([["book", { account: "guest" }], ["startPayment", { account: "guest" }]]);
    expect(bookSpots).not.toHaveBeenCalled();
    expect(payForBooking).not.toHaveBeenCalled();
  });

  it("says how long to wait after holding one event's spots too often", async () => {
    bookSpots.mockResolvedValue({ ok: false, reason: "too-many-tries", waitMinutes: 1400 });
    expect(await bookSpotsAction({ error: null }, form({ eventId, spots: "2" }))).toEqual({ error: "Too many tries. Wait 24 hours, then try again." });
  });

  it("books as the signed-in guest and refreshes the page", async () => {
    bookSpots.mockResolvedValue({ ok: true, status: "confirmed" });
    expect(await bookSpotsAction({ error: null }, form({ eventId, spots: "2" }))).toEqual({ error: null });
    expect(bookSpots).toHaveBeenCalledWith({
      guest: { id: "guest", name: "Tirunesh", email: "t@example.com" },
      eventId,
      spots: 2,
      now: expect.any(Date),
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("explains a refusal, with how many spots are left when that's the reason", async () => {
    bookSpots.mockResolvedValue({ ok: false, reason: "not-enough-spots", spotsLeft: 1 });
    expect(await bookSpotsAction({ error: null }, form({ eventId, spots: "3" }))).toEqual({
      error: "Someone took those spots first. Only 1 left now.",
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("goes straight on to Chapa after holding spots on a paid event", async () => {
    bookSpots.mockResolvedValue({ ok: true, status: "pending" });
    payForBooking.mockResolvedValue({ ok: true, checkoutUrl: "https://checkout.chapa.co/x", txRef: "meda-x" });
    await expect(bookSpotsAction({ error: null }, form({ eventId, spots: "1" }))).rejects.toThrow("redirect:https://checkout.chapa.co/x");
    expect(payForBooking).toHaveBeenCalledWith({
      payer: { id: "guest", name: "Tirunesh", email: "t@example.com" },
      eventId,
      now: expect.any(Date),
    });
  });

  it("keeps the hold and explains when payments aren't switched on", async () => {
    bookSpots.mockResolvedValue({ ok: true, status: "pending" });
    payForBooking.mockResolvedValue({ ok: false, reason: "payments-off" });
    expect(await bookSpotsAction({ error: null }, form({ eventId, spots: "1" }))).toEqual({
      error: "Online payment isn't switched on yet. Your spots stay held until the hold ends.",
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("sends signed-out people to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(bookSpotsAction({ error: null }, form({ eventId, spots: "1" }))).rejects.toThrow("redirect:/auth/sign-in");
    expect(bookSpots).not.toHaveBeenCalled();
  });
});

describe("payBookingAction", () => {
  it("opens Chapa for the held booking, or says the hold has ended", async () => {
    payForBooking.mockResolvedValue({ ok: true, checkoutUrl: "https://checkout.chapa.co/y", txRef: "meda-y" });
    await expect(payBookingAction({ error: null }, form({ eventId }))).rejects.toThrow("redirect:https://checkout.chapa.co/y");
    payForBooking.mockResolvedValue({ ok: false, reason: "no-held-booking" });
    expect(await payBookingAction({ error: null }, form({ eventId }))).toEqual({ error: "Your hold has ended. Book again to pay." });
  });
});

describe("cancelBookingAction", () => {
  it("cancels the signed-in guest's booking and refreshes", async () => {
    cancelMyBooking.mockResolvedValue({ ok: true, refundDue: [] });
    expect(await cancelBookingAction({ error: null }, form({ eventId }))).toEqual({ error: null });
    expect(cancelMyBooking).toHaveBeenCalledWith({ userId: "guest", eventId, now: expect.any(Date) });
    expect(refresh).toHaveBeenCalled();
  });

  it("explains why it couldn't cancel", async () => {
    cancelMyBooking.mockResolvedValue({ ok: false, reason: "started" });
    expect(await cancelBookingAction({ error: null }, form({ eventId }))).toEqual({ error: "This event has already started." });
  });
});

describe("while a Meda admin views Meda as the guest (issue #80)", () => {
  it("refuses booking, paying and cancelling, without touching the booking", async () => {
    viewing.by = "admin-1";
    const blocked = { error: "That's off while a Meda admin is viewing Meda as this person." };
    expect(await bookSpotsAction({ error: null }, form({ eventId, spots: "1" }))).toEqual(blocked);
    expect(await payBookingAction({ error: null }, form({ eventId }))).toEqual(blocked);
    expect(await cancelBookingAction({ error: null }, form({ eventId }))).toEqual(blocked);
    expect(bookSpots).not.toHaveBeenCalled();
    expect(payForBooking).not.toHaveBeenCalled();
    expect(cancelMyBooking).not.toHaveBeenCalled();
  });

  it("refuses reporting an event as the guest", async () => {
    viewing.by = "admin-1";
    expect(await reportEventAction({ sent: false, error: null }, form({ eventId, reason: "fake" }))).toEqual({
      sent: false,
      error: "That's off while a Meda admin is viewing Meda as this person.",
    });
    expect(reportEvent).not.toHaveBeenCalled();
  });
});

describe("reportEventAction (issue #85)", () => {
  it("sends the signed-in person's report and refreshes the page when it paused sales", async () => {
    signedInUser.mockResolvedValue({ id: "guest", name: "Guest", email: "guest@example.com" });
    reportEvent.mockResolvedValue({ ok: true, paused: false });
    expect(await reportEventAction({ sent: false, error: null }, form({ eventId, reason: "fake", note: "No such venue" }))).toEqual({ sent: true, error: null });
    expect(reportEvent).toHaveBeenCalledWith({ userId: "guest", eventId, reason: "fake", note: "No such venue", now: expect.any(Date) });
    expect(refresh).not.toHaveBeenCalled();

    reportEvent.mockResolvedValue({ ok: true, paused: true });
    await reportEventAction({ sent: false, error: null }, form({ eventId, reason: "fake" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("explains a refusal, and sends signed-out visitors to sign in", async () => {
    signedInUser.mockResolvedValue({ id: "guest", name: "Guest", email: "guest@example.com" });
    reportEvent.mockResolvedValue({ ok: false, reason: "invalid" });
    expect(await reportEventAction({ sent: false, error: null }, form({ eventId }))).toEqual({ sent: false, error: "Choose what's wrong with the event.", field: "reason" });
    reportEvent.mockResolvedValue({ ok: false, reason: "already-reported" });
    expect(await reportEventAction({ sent: false, error: null }, form({ eventId, reason: "fake" }))).toEqual({ sent: false, error: "You already reported this event." });
    signedInUser.mockResolvedValue(null);
    await expect(reportEventAction({ sent: false, error: null }, form({ eventId, reason: "fake" }))).rejects.toThrow("redirect:/auth/sign-in");
  });
});

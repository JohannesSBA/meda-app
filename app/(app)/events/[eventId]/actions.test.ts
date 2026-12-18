// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const bookSpots = vi.fn();
const cancelMyBooking = vi.fn();
const refresh = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/bookings/service", () => ({ bookSpots, cancelMyBooking }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { bookSpotsAction, cancelBookingAction } = await import("@/app/(app)/events/[eventId]/actions");

const eventId = "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab";
function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "guest", name: "Tirunesh", email: "t@example.com" });
});

describe("bookSpotsAction", () => {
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

  it("sends signed-out people to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(bookSpotsAction({ error: null }, form({ eventId, spots: "1" }))).rejects.toThrow("redirect:/auth/sign-in");
    expect(bookSpots).not.toHaveBeenCalled();
  });
});

describe("cancelBookingAction", () => {
  it("cancels the signed-in guest's booking and refreshes", async () => {
    cancelMyBooking.mockResolvedValue({ ok: true });
    expect(await cancelBookingAction({ error: null }, form({ eventId }))).toEqual({ error: null });
    expect(cancelMyBooking).toHaveBeenCalledWith({ userId: "guest", eventId, now: expect.any(Date) });
    expect(refresh).toHaveBeenCalled();
  });

  it("explains why it couldn't cancel", async () => {
    cancelMyBooking.mockResolvedValue({ ok: false, reason: "started" });
    expect(await cancelBookingAction({ error: null }, form({ eventId }))).toEqual({ error: "This event has already started." });
  });
});

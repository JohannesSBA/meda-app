// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const checkInGuest = vi.fn();
/** Set to act as an admin viewing Meda as this person (issue #80). */
const blockedWhileViewingAs = vi.hoisted(() => vi.fn<() => Promise<string | null>>(async () => null));
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/tickets/service", () => ({ checkInGuest }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { checkInAction } = await import("@/app/(app)/events/[eventId]/check-in/actions");
const idle = { tone: "idle" as const, message: null };
function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "host", name: "Abebe", email: "a@example.com" });
});

describe("checkInAction", () => {
  it("tries no more tickets after too many", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await checkInAction(idle, form({ eventId: "e", code: "T1.x.y" }))).toEqual({ tone: "error", message: "Wait" });
    expect(refusedByLimit).toHaveBeenCalledWith("checkIn", { account: expect.any(String) });
    expect(checkInGuest).not.toHaveBeenCalled();
  });

  it("checks nobody in while an admin views Meda as the host (issue #118)", async () => {
    blockedWhileViewingAs.mockResolvedValueOnce("Viewing");
    expect(await checkInAction(idle, form({ eventId: "e", code: "T1.x.y" }))).toEqual({ tone: "error", message: "Viewing" });
    expect(checkInGuest).not.toHaveBeenCalled();
  });

  it("checks in by code and welcomes the guest", async () => {
    checkInGuest.mockResolvedValue({ ok: true, name: "Tirunesh", spots: 2, alreadyAt: null });
    expect(await checkInAction(idle, form({ eventId: "e", code: "T1.x.y" }))).toEqual({ tone: "ok", message: "Tirunesh is in · 2 spots" });
    expect(checkInGuest).toHaveBeenCalledWith({ hostId: "host", eventId: "e", ticket: { code: "T1.x.y" }, now: expect.any(Date) });
  });

  it("checks in from the list by booking id, and warns about a ticket already used", async () => {
    checkInGuest.mockResolvedValue({ ok: true, name: "Tirunesh", spots: 1, alreadyAt: new Date("2026-12-19T13:05:00Z") });
    expect(await checkInAction(idle, form({ eventId: "e", bookingId: "b" }))).toEqual({
      tone: "warn",
      message: "Tirunesh was already checked in at 4:05 PM.",
    });
    expect(checkInGuest).toHaveBeenCalledWith(expect.objectContaining({ ticket: { bookingId: "b" } }));
  });

  it("explains a refusal", async () => {
    checkInGuest.mockResolvedValue({ ok: false, reason: "bad-code" });
    expect(await checkInAction(idle, form({ eventId: "e", code: "nope" }))).toEqual({ tone: "error", message: "That isn't a valid Meda ticket code." });
  });

  it("sends signed-out people to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(checkInAction(idle, form({ eventId: "e", code: "x" }))).rejects.toThrow("redirect:/auth/sign-in");
  });
});

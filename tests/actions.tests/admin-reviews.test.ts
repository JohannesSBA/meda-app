// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdmin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin/access", () => ({ isAdmin }));
const signedInUser = vi.fn();
const clearEventReview = vi.fn();
const redirect = vi.fn((to: string) => {
  throw new Error(`redirected to ${to}`);
});
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/review/service", () => ({ clearEventReview }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect, notFound }));

const { clearReviewAction } = await import("@/app/(app)/admin/reviews/actions");

const EVENT = "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f";
function form(): FormData {
  const data = new FormData();
  data.set("eventId", EVENT);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  isAdmin.mockImplementation(async (id: string) => id === "admin-1");
  signedInUser.mockResolvedValue({ id: "admin-1" });
  clearEventReview.mockResolvedValue({ ok: true });
});

describe("clearReviewAction", () => {
  it("lets the event go live as the signed-in admin and says so", async () => {
    await expect(clearReviewAction(form())).rejects.toThrow("redirected to /admin/reviews?notice=cleared");
    expect(clearEventReview).toHaveBeenCalledWith({ adminId: "admin-1", eventId: EVENT, now: expect.any(Date) });
  });

  it("says when the event was no longer waiting", async () => {
    clearEventReview.mockResolvedValue({ ok: false, reason: "not-held" });
    await expect(clearReviewAction(form())).rejects.toThrow("redirected to /admin/reviews?notice=not-held");
  });

  it("gives everyone else a 404 and changes nothing", async () => {
    signedInUser.mockResolvedValue({ id: "someone" });
    await expect(clearReviewAction(form())).rejects.toThrow("not found");
    signedInUser.mockResolvedValue(null);
    await expect(clearReviewAction(form())).rejects.toThrow("not found");
    expect(clearEventReview).not.toHaveBeenCalled();
  });
});

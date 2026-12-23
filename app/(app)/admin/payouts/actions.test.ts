// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdmin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin/access", () => ({ isAdmin }));
const hasRecentPassword = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/recent-password", () => ({ hasRecentPassword }));
const signedInUser = vi.fn();
const reviewHeldPayout = vi.fn();
const redirect = vi.fn((to: string) => {
  throw new Error(`redirected to ${to}`);
});
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/payouts/service", () => ({ reviewHeldPayout }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect, notFound }));

const { releasePayoutAction, stopPayoutAction } = await import("@/app/(app)/admin/payouts/actions");

const PAYOUT = "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f";
function form(): FormData {
  const data = new FormData();
  data.set("payoutId", PAYOUT);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  isAdmin.mockImplementation(async (id: string) => id === "admin-1");
  signedInUser.mockResolvedValue({ id: "admin-1" });
  hasRecentPassword.mockResolvedValue(true);
  reviewHeldPayout.mockResolvedValue({ ok: true });
});

describe("admin payout review", () => {
  it("releases or stops as the signed-in admin and says so", async () => {
    await expect(releasePayoutAction(form())).rejects.toThrow("redirected to /admin/payouts?notice=released");
    expect(reviewHeldPayout).toHaveBeenCalledWith({ payoutId: PAYOUT, adminId: "admin-1", release: true, now: expect.any(Date) });
    await expect(stopPayoutAction(form())).rejects.toThrow("redirected to /admin/payouts?notice=stopped");
    expect(reviewHeldPayout).toHaveBeenLastCalledWith({ payoutId: PAYOUT, adminId: "admin-1", release: false, now: expect.any(Date) });
  });

  it("decides nothing until the admin types their password (MED-45)", async () => {
    hasRecentPassword.mockResolvedValue(false);
    await expect(releasePayoutAction(form())).rejects.toThrow("redirected to /admin/payouts?notice=password");
    await expect(stopPayoutAction(form())).rejects.toThrow("redirected to /admin/payouts?notice=password");
    expect(reviewHeldPayout).not.toHaveBeenCalled();
  });

  it("says when someone else decided first", async () => {
    reviewHeldPayout.mockResolvedValue({ ok: false, reason: "not-in-review" });
    await expect(releasePayoutAction(form())).rejects.toThrow("redirected to /admin/payouts?notice=not-in-review");
  });

  it("is a 404 for everyone but admins, signed out too, and changes nothing", async () => {
    signedInUser.mockResolvedValue({ id: "host-1" });
    await expect(releasePayoutAction(form())).rejects.toThrow("not found");
    signedInUser.mockResolvedValue(null);
    await expect(stopPayoutAction(form())).rejects.toThrow("not found");
    expect(reviewHeldPayout).not.toHaveBeenCalled();
  });
});

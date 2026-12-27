// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdmin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin/access", () => ({ isAdmin }));
const hasRecentPassword = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/recent-password", () => ({ hasRecentPassword }));
const signedInUser = vi.fn();
const refundPayment = vi.fn();
const checkRefund = vi.fn();
const recordManualRefund = vi.fn();
const retryRefund = vi.fn();
const redirect = vi.fn((to: string) => {
  throw new Error(`redirected to ${to}`);
});
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/payments/service", () => ({ refundPayment, checkRefund, recordManualRefund, retryRefund }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect, notFound }));

const { checkRefundAction, markRefundedAction, refundWithChapaAction, retryRefundAction } = await import("@/app/(app)/admin/refunds/actions");

const PAYMENT = "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f";
function form(): FormData {
  const data = new FormData();
  data.set("paymentId", PAYMENT);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  isAdmin.mockImplementation(async (id: string) => id === "admin-1");
  signedInUser.mockResolvedValue({ id: "admin-1" });
  hasRecentPassword.mockResolvedValue(true);
});

describe("admin refund actions", () => {
  it("refunds through Chapa as the signed-in admin and shows what happened", async () => {
    refundPayment.mockResolvedValue("sent");
    await expect(refundWithChapaAction(form())).rejects.toThrow("redirected to /admin/refunds?notice=sent");
    expect(refundPayment).toHaveBeenCalledWith({ paymentId: PAYMENT, adminId: "admin-1", now: expect.any(Date) });
  });

  it("sends an unconfirmed refund to Chapa again", async () => {
    retryRefund.mockResolvedValue("retry-refused");
    await expect(retryRefundAction(form())).rejects.toThrow("redirected to /admin/refunds?notice=retry-refused");
    expect(retryRefund).toHaveBeenCalledWith({ paymentId: PAYMENT, adminId: "admin-1", now: expect.any(Date) });
  });

  it("checks a refund with Chapa, and records a refund made by hand", async () => {
    checkRefund.mockResolvedValue("waiting");
    await expect(checkRefundAction(form())).rejects.toThrow("redirected to /admin/refunds?notice=waiting");
    expect(checkRefund).toHaveBeenCalledWith({ paymentId: PAYMENT, now: expect.any(Date) });

    recordManualRefund.mockResolvedValue("refunded");
    await expect(markRefundedAction(form())).rejects.toThrow("redirected to /admin/refunds?notice=refunded");
    expect(recordManualRefund).toHaveBeenCalledWith({ paymentId: PAYMENT, adminId: "admin-1", now: expect.any(Date) });
  });

  it("refunds nothing until the admin types their password, but still checks with Chapa (MED-45)", async () => {
    hasRecentPassword.mockResolvedValue(false);
    for (const action of [refundWithChapaAction, retryRefundAction, markRefundedAction]) {
      await expect(action(form())).rejects.toThrow("redirected to /admin/refunds?notice=password");
    }
    for (const fn of [refundPayment, retryRefund, recordManualRefund]) expect(fn).not.toHaveBeenCalled();
    checkRefund.mockResolvedValue("waiting");
    await expect(checkRefundAction(form())).rejects.toThrow("notice=waiting");
  });

  it("gives anyone who isn't an admin a 404 and touches nothing", async () => {
    signedInUser.mockResolvedValue({ id: "someone" });
    for (const action of [refundWithChapaAction, retryRefundAction, checkRefundAction, markRefundedAction]) {
      await expect(action(form())).rejects.toThrow("not found");
    }
    expect(refundPayment).not.toHaveBeenCalled();
    expect(checkRefund).not.toHaveBeenCalled();
    expect(recordManualRefund).not.toHaveBeenCalled();
  });

  it("is a 404 for a signed-out visitor too, not a sign-in page", async () => {
    signedInUser.mockResolvedValue(null);
    for (const action of [refundWithChapaAction, retryRefundAction, checkRefundAction, markRefundedAction]) {
      await expect(action(form())).rejects.toThrow("not found");
    }
    expect(redirect).not.toHaveBeenCalled();
    expect(recordManualRefund).not.toHaveBeenCalled();
  });
});

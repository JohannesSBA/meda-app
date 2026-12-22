// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdmin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin/access", () => ({ isAdmin }));
const signedInUser = vi.fn();
const dismissEventReports = vi.fn();
const redirect = vi.fn((to: string) => {
  throw new Error(`redirected to ${to}`);
});
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/reports/service", () => ({ dismissEventReports }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect, notFound }));

const { dismissReportsAction } = await import("@/app/(app)/admin/reports/actions");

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
  dismissEventReports.mockResolvedValue({ ok: true });
});

describe("dismissReportsAction", () => {
  it("dismisses as the signed-in admin and says so", async () => {
    await expect(dismissReportsAction(form())).rejects.toThrow("redirected to /admin/reports?notice=dismissed");
    expect(dismissEventReports).toHaveBeenCalledWith({ adminId: "admin-1", eventId: EVENT, now: expect.any(Date) });
  });

  it("says when there was nothing left to dismiss", async () => {
    dismissEventReports.mockResolvedValue({ ok: false, reason: "no-reports" });
    await expect(dismissReportsAction(form())).rejects.toThrow("redirected to /admin/reports?notice=no-reports");
  });

  it("is a 404 for everyone but admins, signed out too, and changes nothing", async () => {
    signedInUser.mockResolvedValue({ id: "guest" });
    await expect(dismissReportsAction(form())).rejects.toThrow("not found");
    signedInUser.mockResolvedValue(null);
    await expect(dismissReportsAction(form())).rejects.toThrow("not found");
    expect(dismissEventReports).not.toHaveBeenCalled();
  });
});

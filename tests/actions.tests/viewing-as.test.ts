// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSignedInSession = vi.fn();
const stopViewingAs = vi.fn();
const redirect = vi.fn((to: string) => {
  throw new Error(`redirected to ${to}`);
});
vi.mock("@/lib/auth/server", () => ({ getSignedInSession }));
vi.mock("@/lib/admin/service", () => ({ stopViewingAs }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect }));

const { stopViewingAsAction } = await import("@/app/(app)/_actions/viewing-as");

beforeEach(() => {
  vi.clearAllMocks();
  stopViewingAs.mockResolvedValue({ ok: true });
});

describe("stopViewingAsAction (issue #80)", () => {
  it("stops as the admin named on the session and returns to the admin page", async () => {
    getSignedInSession.mockResolvedValue({ user: { id: "guest", name: "Hana" }, impersonatedBy: "admin-1" });
    await expect(stopViewingAsAction()).rejects.toThrow("redirected to /admin?notice=stopped-viewing");
    expect(stopViewingAs).toHaveBeenCalledWith({ adminId: "admin-1", userId: "guest", label: "Hana", now: expect.any(Date) });
  });

  it("sends anyone not being viewed to their dashboard, changing nothing", async () => {
    getSignedInSession.mockResolvedValue({ user: { id: "guest", name: "Hana" }, impersonatedBy: null });
    await expect(stopViewingAsAction()).rejects.toThrow("redirected to /dashboard");
    expect(stopViewingAs).not.toHaveBeenCalled();
  });
});

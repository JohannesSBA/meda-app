// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const service = { banAccount: vi.fn(), unbanAccount: vi.fn(), deleteAccountAsAdmin: vi.fn(), deleteEventAsAdmin: vi.fn(), startViewingAs: vi.fn() };
const redirect = vi.fn((to: string) => {
  throw new Error(`redirected to ${to}`);
});
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/service", () => service);
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect, notFound }));

const { banAccountAction, deleteAccountAction, deleteEventAction, unbanAccountAction, viewAsAction } = await import("@/app/(app)/admin/actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ADMIN_USER_IDS", "admin-1");
  signedInUser.mockResolvedValue({ id: "admin-1" });
  for (const fn of Object.values(service)) fn.mockResolvedValue({ ok: true, guests: 0 });
});

describe("admin page actions (issue #80)", () => {
  it("bans as the signed-in admin and returns to the same search", async () => {
    await expect(banAccountAction(form({ userId: "host", reason: "Fake events", q: "dawit" }))).rejects.toThrow("redirected to /admin?notice=banned&q=dawit");
    expect(service.banAccount).toHaveBeenCalledWith({ adminId: "admin-1", userId: "host", reason: "Fake events", now: expect.any(Date) });
  });

  it("shows why an action was refused", async () => {
    service.banAccount.mockResolvedValue({ ok: false, reason: "neon-role" });
    await expect(banAccountAction(form({ userId: "host", reason: "x" }))).rejects.toThrow("redirected to /admin?notice=neon-role");
    service.deleteEventAsAdmin.mockResolvedValue({ ok: false, reason: "not-host" });
    await expect(deleteEventAction(form({ eventId: "e" }))).rejects.toThrow("redirected to /admin?notice=no-event");
  });

  it("passes the typed confirmation and reason through for deletions", async () => {
    await expect(deleteAccountAction(form({ userId: "host", confirm: "Dawit Host", reason: "Fraud" }))).rejects.toThrow(
      "redirected to /admin?notice=account-deleted",
    );
    expect(service.deleteAccountAsAdmin).toHaveBeenCalledWith(expect.objectContaining({ userId: "host", confirm: "Dawit Host", reason: "Fraud" }));
    await expect(deleteEventAction(form({ eventId: "e", confirm: "Run", reason: "Scam" }))).rejects.toThrow("redirected to /admin?notice=event-deleted");
    await expect(unbanAccountAction(form({ userId: "host" }))).rejects.toThrow("redirected to /admin?notice=unbanned");
  });

  it("is a 404 for everyone who isn't an admin, signed out included", async () => {
    signedInUser.mockResolvedValue({ id: "host" });
    await expect(banAccountAction(form({ userId: "guest", reason: "x" }))).rejects.toThrow("not found");
    signedInUser.mockResolvedValue(null);
    await expect(deleteAccountAction(form({ userId: "guest" }))).rejects.toThrow("not found");
    await expect(deleteEventAction(form({ eventId: "e" }))).rejects.toThrow("not found");
    await expect(unbanAccountAction(form({ userId: "guest" }))).rejects.toThrow("not found");
    for (const fn of Object.values(service)) expect(fn).not.toHaveBeenCalled();
  });

  it("opens the person's dashboard once viewing as them starts, or says why not", async () => {
    await expect(viewAsAction(form({ userId: "guest", q: "hana" }))).rejects.toThrow("redirected to /dashboard");
    expect(service.startViewingAs).toHaveBeenCalledWith({ adminId: "admin-1", userId: "guest", now: expect.any(Date) });
    service.startViewingAs.mockResolvedValue({ ok: false, reason: "admin" });
    await expect(viewAsAction(form({ userId: "admin-2", q: "x" }))).rejects.toThrow("redirected to /admin?notice=admin&q=x");
    signedInUser.mockResolvedValue({ id: "guest" });
    await expect(viewAsAction(form({ userId: "host" }))).rejects.toThrow("not found");
  });
});

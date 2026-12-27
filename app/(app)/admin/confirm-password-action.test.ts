// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdmin = vi.fn();
const getSignedInSession = vi.fn();
const confirmRecentPassword = vi.fn();
const reportError = vi.fn();
const refresh = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin/access", () => ({ isAdmin }));
vi.mock("@/lib/auth/server", () => ({ getSignedInSession }));
vi.mock("@/lib/auth/recent-password", () => ({ confirmRecentPassword }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, reportError }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
}));

const { confirmPasswordAction } = await import("@/app/(app)/admin/confirm-password-action");

const session = { id: "s-1", user: { id: "admin-1" }, impersonatedBy: null };
function form(password?: string): FormData {
  const data = new FormData();
  if (password !== undefined) data.set("password", password);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  isAdmin.mockImplementation(async (id: string) => id === "admin-1");
  getSignedInSession.mockResolvedValue(session);
  confirmRecentPassword.mockResolvedValue({ ok: true });
});

describe("confirmPasswordAction (MED-45)", () => {
  it("confirms the admin's password and refreshes the screen", async () => {
    expect(await confirmPasswordAction(null, form("secret"))).toEqual({ confirmed: true });
    expect(confirmRecentPassword).toHaveBeenCalledWith(session, "secret", expect.any(Date));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("explains a missing or wrong password, or too many tries, without reporting it", async () => {
    expect(await confirmPasswordAction(null, form())).toEqual({ error: "Enter your password.", field: "password" });
    expect(confirmRecentPassword).not.toHaveBeenCalled();
    confirmRecentPassword.mockResolvedValue({ ok: false, code: "INVALID_PASSWORD", status: 400 });
    expect(await confirmPasswordAction(null, form("wrong"))).toEqual({ error: "That's not your current password." });
    confirmRecentPassword.mockResolvedValue({ ok: false, waitMinutes: 4 });
    expect(await confirmPasswordAction(null, form("wrong"))).toEqual({ error: "Too many tries. Wait 4 minutes, then try again." });
    expect(refresh).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });

  it("reports a refusal nobody can fix by retyping", async () => {
    confirmRecentPassword.mockResolvedValue({ ok: false, code: "SOMETHING_NEW", status: 500 });
    expect(await confirmPasswordAction(null, form("secret"))).toEqual({ error: "Something went wrong. Try again." });
    expect(reportError).toHaveBeenCalledOnce();
  });

  it("is a 404 for everyone but admins, and while viewing as someone", async () => {
    for (const visitor of [null, { ...session, user: { id: "host" } }, { ...session, impersonatedBy: "admin-2" }]) {
      getSignedInSession.mockResolvedValue(visitor);
      await expect(confirmPasswordAction(null, form("secret"))).rejects.toThrow("not found");
    }
    expect(confirmRecentPassword).not.toHaveBeenCalled();
  });
});

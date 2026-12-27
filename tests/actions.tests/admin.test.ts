// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdmin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin/access", () => ({ isAdmin, isAdminAccount: isAdmin }));
const hasRecentPassword = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/recent-password", () => ({ hasRecentPassword }));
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
const changeHostSelling = vi.fn();
vi.mock("@/lib/hosts/service", async (original) => ({ ...(await original<typeof import("@/lib/hosts/service")>()), changeHostSelling }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));

const { banAccountAction, changeHostSellingAction, deleteAccountAction, deleteEventAction, unbanAccountAction, viewAsAction } = await import("@/app/(app)/admin/actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  isAdmin.mockImplementation(async (id: string) => id === "admin-1");
  signedInUser.mockResolvedValue({ id: "admin-1" });
  hasRecentPassword.mockResolvedValue(true);
  for (const fn of Object.values(service)) fn.mockResolvedValue({ ok: true, guests: 0 });
  changeHostSelling.mockResolvedValue({ ok: true });
});

describe("admin page actions (issue #80)", () => {
  it("bans as the signed-in admin and returns to the same search", async () => {
    await expect(banAccountAction(null, form({ userId: "host", reason: "Fake events", q: "dawit" }))).rejects.toThrow("redirected to /admin?notice=banned&q=dawit");
    expect(service.banAccount).toHaveBeenCalledWith({ adminId: "admin-1", userId: "host", reason: "Fake events", now: expect.any(Date) });
  });

  it("shows why an action was refused", async () => {
    service.banAccount.mockResolvedValue({ ok: false, reason: "already-banned" });
    await expect(banAccountAction(null, form({ userId: "host", reason: "x" }))).rejects.toThrow("redirected to /admin?notice=already-banned");
    service.deleteEventAsAdmin.mockResolvedValue({ ok: false, reason: "not-host" });
    await expect(deleteEventAction(null, form({ eventId: "e" }))).rejects.toThrow("redirected to /admin?notice=no-event");
  });

  it("passes the typed confirmation and reason through for deletions", async () => {
    await expect(deleteAccountAction(null, form({ userId: "host", confirm: "Dawit Host", reason: "Fraud" }))).rejects.toThrow(
      "redirected to /admin?notice=account-deleted",
    );
    expect(service.deleteAccountAsAdmin).toHaveBeenCalledWith(expect.objectContaining({ userId: "host", confirm: "Dawit Host", reason: "Fraud" }));
    await expect(deleteEventAction(null, form({ eventId: "e", confirm: "Run", reason: "Scam" }))).rejects.toThrow("redirected to /admin?notice=event-deleted");
    await expect(unbanAccountAction(form({ userId: "host" }))).rejects.toThrow("redirected to /admin?notice=unbanned");
  });

  it("is a 404 for everyone who isn't an admin, signed out included", async () => {
    signedInUser.mockResolvedValue({ id: "host" });
    await expect(banAccountAction(null, form({ userId: "guest", reason: "x" }))).rejects.toThrow("not found");
    signedInUser.mockResolvedValue(null);
    await expect(deleteAccountAction(null, form({ userId: "guest" }))).rejects.toThrow("not found");
    await expect(deleteEventAction(null, form({ eventId: "e" }))).rejects.toThrow("not found");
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

describe("steps that need the admin's password (MED-45)", () => {
  it("does nothing and asks for it when it wasn't typed recently", async () => {
    hasRecentPassword.mockResolvedValue(false);
    await expect(deleteAccountAction(null, form({ userId: "host", confirm: "Dawit Host", reason: "Fraud", q: "dawit" }))).rejects.toThrow("redirected to /admin?notice=password&q=dawit");
    await expect(viewAsAction(form({ userId: "guest" }))).rejects.toThrow("redirected to /admin?notice=password");
    await expect(changeHostSellingAction(form({ userId: "host", change: "approve-split", subaccountId: "sub-1" }))).rejects.toThrow("redirected to /admin?notice=password");
    expect(service.deleteAccountAsAdmin).not.toHaveBeenCalled();
    expect(service.startViewingAs).not.toHaveBeenCalled();
    expect(changeHostSelling).not.toHaveBeenCalled();
  });

  it("still bans and stops paying at checkout without it, because those protect people", async () => {
    hasRecentPassword.mockResolvedValue(false);
    await expect(banAccountAction(null, form({ userId: "host", reason: "Fake events" }))).rejects.toThrow("notice=banned");
    await expect(changeHostSellingAction(form({ userId: "host", change: "revoke-split" }))).rejects.toThrow("notice=split-revoked");
  });
});

describe("host selling actions (issue #83)", () => {
  it("passes the change and the payout account the admin saw, and says what happened", async () => {
    await expect(changeHostSellingAction(form({ userId: "host", change: "approve-split", subaccountId: "sub-1", q: "abebe" }))).rejects.toThrow(
      "redirected to /admin?notice=split-approved&q=abebe",
    );
    expect(changeHostSelling).toHaveBeenCalledWith({ adminId: "admin-1", userId: "host", change: "approve-split", subaccountId: "sub-1", now: expect.any(Date) });
    changeHostSelling.mockResolvedValue({ ok: false, reason: "banned" });
    await expect(changeHostSellingAction(form({ userId: "host", change: "lift-caps" }))).rejects.toThrow("redirected to /admin?notice=host-banned");
  });

  it("refuses an unknown change, the admin's own account and other admins before touching anything", async () => {
    await expect(changeHostSellingAction(form({ userId: "host", change: "delete" }))).rejects.toThrow("redirected to /admin?notice=unchanged");
    await expect(changeHostSellingAction(form({ userId: "admin-1", change: "lift-caps" }))).rejects.toThrow("redirected to /admin?notice=self");
    isAdmin.mockImplementation(async (id: string) => id === "admin-1" || id === "admin-2");
    await expect(changeHostSellingAction(form({ userId: "admin-2", change: "lift-caps" }))).rejects.toThrow("redirected to /admin?notice=admin");
    expect(changeHostSelling).not.toHaveBeenCalled();
  });

  it("is a 404 for anyone but an admin", async () => {
    signedInUser.mockResolvedValue({ id: "host" });
    await expect(changeHostSellingAction(form({ userId: "x", change: "lift-caps" }))).rejects.toThrow("not found");
  });
});

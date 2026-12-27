// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireWorkspace = vi.fn();
const featureEnabled = vi.fn();
const findSetup = vi.fn();
const getSignedInSession = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ getSignedInSession }));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/feature-flags/service", () => ({ featureEnabled }));
vi.mock("@/lib/organizations/setup", () => ({ findSetup, leaveStep: vi.fn(), putOffSetup: vi.fn(), saveOffers: vi.fn() }));
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { isSettingUp, leaveIfSetupIsOff, requireSetup, sendOwnerToSetup } = await import("@/lib/organizations/setup-service");

const OWNER = { organizationId: "o1", role: "owner", pausedAt: null } as const;
const FRESH = { isStarted: false, offers: null, done: [], skipped: [], closedAt: null };

beforeEach(() => {
  vi.resetAllMocks();
  requireWorkspace.mockResolvedValue(OWNER);
  featureEnabled.mockResolvedValue(true);
  findSetup.mockResolvedValue(FRESH);
  getSignedInSession.mockResolvedValue({ impersonatedBy: null });
});

describe("who sets up a partner (MED-76)", () => {
  it("sends a new owner to the wizard, until it's closed", async () => {
    await expect(sendOwnerToSetup()).rejects.toThrow("redirected to /partner/setup");
    findSetup.mockResolvedValue({ ...FRESH, closedAt: new Date() });
    await expect(sendOwnerToSetup()).resolves.toBeUndefined();
  });

  it("leaves staff, a paused partner and everyone while the flag is off on the calendar", async () => {
    expect(await isSettingUp({ ...OWNER, role: "manager" })).toBe(false);
    expect(await isSettingUp({ ...OWNER, pausedAt: new Date() })).toBe(false);
    featureEnabled.mockResolvedValue(false);
    expect(await isSettingUp(OWNER)).toBe(false);
    expect(findSetup).not.toHaveBeenCalled();
  });

  it("doesn't send an admin who is viewing as the owner", async () => {
    getSignedInSession.mockResolvedValue({ impersonatedBy: "admin" });
    await expect(sendOwnerToSetup()).resolves.toBeUndefined();
  });

  it("stops a wizard action once the flag is off", async () => {
    await expect(leaveIfSetupIsOff()).resolves.toBeUndefined();
    featureEnabled.mockResolvedValue(false);
    await expect(leaveIfSetupIsOff()).rejects.toThrow("redirected to /partner");
  });

  it("opens the wizard's screens for an owner, not while it's off or the partner is paused", async () => {
    expect(await requireSetup()).toEqual({ workspace: OWNER, setup: FRESH });
    expect(requireWorkspace).toHaveBeenCalledWith("manageVenue");
    requireWorkspace.mockResolvedValue({ ...OWNER, pausedAt: new Date() });
    await expect(requireSetup()).rejects.toThrow("redirected to /partner");
    featureEnabled.mockResolvedValue(false);
    await expect(requireSetup()).rejects.toThrow("not found");
  });
});

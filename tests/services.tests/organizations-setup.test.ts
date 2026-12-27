// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/organizations/workspace";

const requireWorkspace = vi.fn();
const featureEnabled = vi.fn();
const findSetup = vi.fn();
const getSignedInSession = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ getSignedInSession }));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/feature-flags/service", () => ({ featureEnabled }));
vi.mock("@/lib/organizations/setup", () => ({ findSetup, leaveStep: vi.fn(), putOffSetup: vi.fn(), saveOffers: vi.fn(), setListHidden: vi.fn() }));
const loadSecondStep = vi.fn();
vi.mock("@/lib/auth/second-step", () => ({ loadSecondStep }));
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { isSettingUp, leaveIfSetupIsOff, loadSetupList, loadStaffWelcome, requireSetup, sendOwnerToSetup } = await import("@/lib/organizations/setup-service");

const OWNER = { organizationId: "o1", role: "owner", pausedAt: null, user: { id: "u1" } } as never as Workspace;
const FRESH = { isStarted: false, offers: null, done: [], skipped: [], closedAt: null, listHiddenAt: null };

beforeEach(() => {
  vi.resetAllMocks();
  requireWorkspace.mockResolvedValue(OWNER);
  featureEnabled.mockResolvedValue(true);
  findSetup.mockResolvedValue(FRESH);
  getSignedInSession.mockResolvedValue({ impersonatedBy: null });
  loadSecondStep.mockResolvedValue({ isOn: true, use: "offered" });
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

describe("what's left to set up (MED-81)", () => {
  const closed = { ...FRESH, isStarted: true, offers: "events", done: ["welcome", "team", "first"], skipped: ["place"], closedAt: new Date() };

  it("is for the owner of a partner that is through with the wizard", async () => {
    findSetup.mockResolvedValue(closed);
    const list = await loadSetupList(OWNER);
    expect(list).toMatchObject({ isHidden: false });
    expect(list?.items).toContainEqual({ item: "place", isDone: false });
    expect(list?.items).toContainEqual({ item: "second-step", isDone: true });
    findSetup.mockResolvedValue({ ...closed, listHiddenAt: new Date() });
    expect(await loadSetupList(OWNER)).toMatchObject({ isHidden: true });
  });

  it("isn't for staff, a paused partner, one still in the wizard, or anyone while it's off", async () => {
    expect(await loadSetupList(OWNER)).toBeNull();
    findSetup.mockResolvedValue(closed);
    expect(await loadSetupList({ ...OWNER, role: "manager" })).toBeNull();
    expect(await loadSetupList({ ...OWNER, pausedAt: new Date() })).toBeNull();
    featureEnabled.mockResolvedValue(false);
    expect(await loadSetupList(OWNER)).toBeNull();
  });
});

describe("welcoming staff (MED-82)", () => {
  const STAFF = { ...OWNER, organizationName: "Bole pitch", role: "receptionist", seesReports: false } as Workspace;

  it("gives staff their role, their tasks and the screen they work from", async () => {
    requireWorkspace.mockResolvedValue(STAFF);
    findSetup.mockResolvedValue({ ...FRESH, offers: "pitches", done: ["pitches"] });
    expect(await loadStaffWelcome()).toEqual({ organizationName: "Bole pitch", role: "receptionist", opens: "calendar", tasks: ["find-guest", "check-in"], missing: ["place"] });
    requireWorkspace.mockResolvedValue({ ...STAFF, role: "accountant" });
    expect(await loadStaffWelcome()).toMatchObject({ role: "accountant", opens: "reports", missing: [] });
  });

  it("isn't there for the owner, or while the flag is off", async () => {
    await expect(loadStaffWelcome()).rejects.toThrow("not found");
    requireWorkspace.mockResolvedValue(STAFF);
    featureEnabled.mockResolvedValue(false);
    await expect(loadStaffWelcome()).rejects.toThrow("not found");
  });
});

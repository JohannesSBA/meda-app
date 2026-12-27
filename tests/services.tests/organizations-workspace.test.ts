// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const findMembership = vi.fn();
const reportError = vi.fn();
const inviteStaff = vi.fn();
const withdrawStaffInvite = vi.fn();
const emailInvite = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, reportError }));
vi.mock("@/lib/organizations/queries", () => ({ findMembership, findDeal: vi.fn() }));
vi.mock("@/lib/organizations/service", () => ({ emailInvite }));
vi.mock("@/lib/organizations/team", () => ({ changeStaffAccess: vi.fn(), inviteStaff, withdrawStaffInvite, listTeam: vi.fn(), removeStaff: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
  unstable_rethrow: vi.fn(),
}));

const { inviteToTeam, requireWorkspace, sendPartnersToWorkspace, withdrawInvite } = await import("@/lib/organizations/workspace");

const USER = { id: "u1", name: "Sara", email: "sara@pitch.et" };
const MEMBERSHIP = { organizationId: "o1", organizationName: "Bole pitch", role: "manager", seesReports: false, pausedAt: null };
const NOW = new Date("2026-12-22T12:00:00Z");

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue(USER);
  findMembership.mockResolvedValue(MEMBERSHIP);
});

describe("who gets into the workspace", () => {
  it("lets a partner's people in, gives a regular account a 404 and sends a visitor to sign in", async () => {
    expect(await requireWorkspace()).toEqual({ ...MEMBERSHIP, user: USER });
    findMembership.mockResolvedValue(null);
    await expect(requireWorkspace()).rejects.toThrow("not found");
    signedInUser.mockResolvedValue(null);
    await expect(requireWorkspace()).rejects.toThrow("redirected to /auth/sign-in");
  });

  it("gives a 404 to a member whose role doesn't include the screen (MED-64)", async () => {
    expect(await requireWorkspace("runEvents")).toMatchObject({ role: "manager" });
    await expect(requireWorkspace("seeReports")).rejects.toThrow("not found");
    findMembership.mockResolvedValue({ ...MEMBERSHIP, seesReports: true });
    expect(await requireWorkspace("seeReports")).toMatchObject({ seesReports: true });
    await expect(requireWorkspace("manageVenue")).rejects.toThrow("not found");
  });

  it("sends partners away from regular pages, and nobody else", async () => {
    await expect(sendPartnersToWorkspace()).rejects.toThrow("redirected to /partner");
    await expect(sendPartnersToWorkspace("/partner/events/e1")).rejects.toThrow("redirected to /partner/events/e1");
    findMembership.mockResolvedValue(null);
    await expect(sendPartnersToWorkspace()).resolves.toBeUndefined();
    signedInUser.mockResolvedValue(null);
    await expect(sendPartnersToWorkspace()).resolves.toBeUndefined();
  });

  it("keeps regular pages open when the lookup fails, and reports it", async () => {
    findMembership.mockRejectedValue(new Error("database is down"));
    await expect(sendPartnersToWorkspace()).resolves.toBeUndefined();
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), { operation: "organizations.send_to_workspace" });
  });
});

describe("staff invites", () => {
  it("emails the link only when the invite was saved", async () => {
    const invite = { email: "new@pitch.et", code: "abc", organizationName: "Bole pitch" };
    inviteStaff.mockResolvedValueOnce({ ok: true, invite }).mockResolvedValueOnce({ ok: false, reason: "not-owner" });
    emailInvite.mockResolvedValue(true);
    const request = { ownerId: "u1", email: invite.email, access: { role: "receptionist", seesReports: false } as const, now: NOW };
    expect(await inviteToTeam(request)).toEqual({ ok: true, emailed: true });
    expect(emailInvite).toHaveBeenCalledWith("u1", "receptionist", invite);
    expect(await inviteToTeam(request)).toEqual({ ok: false, reason: "not-owner" });
    expect(emailInvite).toHaveBeenCalledOnce();
  });

  it("treats a made-up invite id as already withdrawn", async () => {
    expect(await withdrawInvite({ ownerId: "u1", inviteId: "nope" })).toEqual({ ok: true });
    expect(withdrawStaffInvite).not.toHaveBeenCalled();
  });
});

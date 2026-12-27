// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const refresh = vi.fn();
const team = { inviteToTeam: vi.fn(), withdrawInvite: vi.fn(), removeFromTeam: vi.fn(), changeTeamAccess: vi.fn(), loadMembership: vi.fn() };
const endStaffDevices = vi.fn();
vi.mock("@/lib/devices/service", () => ({ endStaffDevices }));
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/organizations/workspace", () => team);
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { changeRoleAction, inviteStaffAction, removeStaffAction, signOutStaffAction, withdrawInviteAction } = await import("@/app/(partner)/partner/settings/actions");

function form(email: string): FormData {
  const data = new FormData();
  data.set("email", email);
  data.set("role", "manager");
  data.set("seesReports", "yes");
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "owner" });
  blocked.mockResolvedValue(null);
  team.loadMembership.mockResolvedValue({ role: "owner" });
});

describe("managing staff", () => {
  it("invites nobody after too many invites, and counts only an owner's", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await inviteStaffAction(null, form("a@b.et"))).toEqual({ error: "Wait" });
    expect(refusedByLimit).toHaveBeenCalledWith("inviteStaff", { account: "owner", email: "a@b.et" });
    team.loadMembership.mockResolvedValue({ role: "manager" });
    expect(await inviteStaffAction(null, form("a@b.et"))).toEqual({ error: "Only the owner can do that." });
    expect(refusedByLimit).toHaveBeenCalledOnce();
    expect(team.inviteToTeam).not.toHaveBeenCalled();
  });

  it("invites as the signed-in person and says whether the email went out", async () => {
    team.inviteToTeam.mockResolvedValueOnce({ ok: true, emailed: true }).mockResolvedValueOnce({ ok: true, emailed: false });
    expect(await inviteStaffAction(null, form(" Staff@Pitch.et "))).toEqual({ notice: "Invite sent to staff@pitch.et." });
    expect(team.inviteToTeam).toHaveBeenCalledWith({ ownerId: "owner", email: "staff@pitch.et", access: { role: "manager", seesReports: true }, now: expect.any(Date) });
    expect(refresh).toHaveBeenCalledOnce();
    expect(await inviteStaffAction(null, form("staff@pitch.et"))).toEqual({ error: expect.stringContaining("didn't go out") });
  });

  it("says which field to correct", async () => {
    expect(await inviteStaffAction(null, form(""))).toEqual({ error: "Enter their email address.", field: "email" });
    expect(await inviteStaffAction(null, form("nope"))).toMatchObject({ error: expect.stringContaining("name@example.com"), field: "email" });
    expect(team.inviteToTeam).not.toHaveBeenCalled();
    team.inviteToTeam.mockResolvedValue({ ok: false, reason: "not-owner" });
    expect(await inviteStaffAction(null, form("a@b.et"))).toEqual({ error: "Only the owner can do that." });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("gives someone the role that was picked, and asks for one when none was (MED-64)", async () => {
    const none = form("a@b.et");
    none.delete("role");
    expect(await inviteStaffAction(null, none)).toEqual({ error: "Choose a role.", field: "role" });
    expect(await changeRoleAction("staff", null, none)).toEqual({ error: "Choose a role.", field: "role" });
    team.changeTeamAccess.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "not-owner" });
    const accountant = form("");
    accountant.set("role", "accountant");
    expect(await changeRoleAction("staff", null, accountant)).toEqual({ notice: "Role saved." });
    // The reports box is a manager's: an accountant sees them anyway.
    expect(team.changeTeamAccess).toHaveBeenCalledWith({ ownerId: "owner", userId: "staff", access: { role: "accountant", seesReports: false } });
    expect(await changeRoleAction("staff", null, accountant)).toEqual({ error: "Only the owner can do that." });
    blocked.mockResolvedValue("Viewing as someone");
    expect(await changeRoleAction("staff", null, accountant)).toEqual({ error: "Viewing as someone" });
    expect(team.changeTeamAccess).toHaveBeenCalledTimes(2);
  });

  it("removes and withdraws as the signed-in person", async () => {
    team.removeFromTeam.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "not-owner" });
    team.withdrawInvite.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "not-owner" });
    expect(await removeStaffAction("staff")).toEqual({ notice: "Removed from your staff." });
    expect(team.removeFromTeam).toHaveBeenCalledWith({ ownerId: "owner", userId: "staff" });
    expect(await withdrawInviteAction("i1")).toEqual({ notice: "Invite withdrawn." });
    expect(team.withdrawInvite).toHaveBeenCalledWith({ ownerId: "owner", inviteId: "i1" });
    expect(await removeStaffAction("staff")).toEqual({ error: "Only the owner can do that." });
    expect(await withdrawInviteAction("i1")).toEqual({ error: "Only the owner can do that." });
  });

  it("signs a staff member out everywhere as the signed-in person (MED-43)", async () => {
    endStaffDevices.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "not-owner" });
    expect(await signOutStaffAction("staff")).toEqual({ notice: "Signed out on all their devices." });
    expect(endStaffDevices).toHaveBeenCalledWith({ ownerId: "owner", userId: "staff" });
    expect(await signOutStaffAction("staff")).toEqual({ error: "Only the owner can do that." });
  });

  it("does nothing for an admin viewing as the owner, or a visitor", async () => {
    blocked.mockResolvedValue("Not while viewing as someone");
    const refused = { error: "Not while viewing as someone" };
    expect(await inviteStaffAction(null, form("a@b.et"))).toMatchObject(refused);
    expect(await removeStaffAction("staff")).toEqual(refused);
    expect(await withdrawInviteAction("i1")).toEqual(refused);
    expect(await signOutStaffAction("staff")).toEqual(refused);
    expect(endStaffDevices).not.toHaveBeenCalled();
    signedInUser.mockResolvedValue(null);
    await expect(removeStaffAction("staff")).rejects.toThrow("redirected to /auth/sign-in");
    for (const call of Object.values(team)) expect(call).not.toHaveBeenCalled();
  });
});

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const service = {
  deleteMyGroup: vi.fn(),
  editMyGroup: vi.fn(),
  leaveMyGroup: vi.fn(),
  promoteGroupMember: vi.fn(),
  removeGroupMember: vi.fn(),
  resetGroupInvite: vi.fn(),
};
const refresh = vi.fn();
/** Set to act as an admin viewing Meda as this person (issue #80). */
const blockedWhileViewingAs = vi.hoisted(() => vi.fn<() => Promise<string | null>>(async () => null));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/groups/service", () => service);
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const actions = await import("@/app/(app)/my-groups/[groupId]/actions");
const GROUP = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

function form(values: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "organizer", name: "Abebe", email: "a@example.com" });
});

describe("group page actions", () => {
  it("change nothing while an admin views Meda as the organizer (MED-50)", async () => {
    blockedWhileViewingAs.mockResolvedValue("Viewing");
    for (const action of Object.values(actions)) {
      expect(await action(GROUP, null, form({ userId: "m", confirm: "yes", name: "Bole Lions", kind: "team" }))).toEqual({ tone: "error", message: "Viewing" });
    }
    for (const fn of Object.values(service)) expect(fn).not.toHaveBeenCalled();
    blockedWhileViewingAs.mockResolvedValue(null);
  });

  it("send signed-out people to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(actions.removeMemberAction(GROUP, null, form({ userId: "m" }))).rejects.toThrow("redirect:/auth/sign-in");
    await expect(actions.deleteGroupAction(GROUP, null, form({ confirm: "yes" }))).rejects.toThrow("redirect:/auth/sign-in");
    expect(service.removeGroupMember).not.toHaveBeenCalled();
    expect(service.deleteMyGroup).not.toHaveBeenCalled();
  });

  it("removes and promotes the member named in the form, then refreshes", async () => {
    service.removeGroupMember.mockResolvedValue({ ok: true });
    service.promoteGroupMember.mockResolvedValue({ ok: true });
    expect(await actions.removeMemberAction(GROUP, null, form({ userId: "m1" }))).toBeNull();
    expect(service.removeGroupMember).toHaveBeenCalledWith({ groupId: GROUP, actorId: "organizer", targetId: "m1" });
    expect(await actions.promoteMemberAction(GROUP, null, form({ userId: "m2" }))).toBeNull();
    expect(service.promoteGroupMember).toHaveBeenCalledWith({ groupId: GROUP, actorId: "organizer", targetId: "m2" });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("explains refusals without refreshing", async () => {
    service.removeGroupMember.mockResolvedValue({ ok: false, reason: "organizer" });
    expect(await actions.removeMemberAction(GROUP, null, form({ userId: "o2" }))).toEqual({
      tone: "error",
      message: "Organizers can't be removed. They can leave themselves.",
    });
    service.promoteGroupMember.mockResolvedValue({ ok: false, reason: "not-organizer" });
    expect(await actions.promoteMemberAction(GROUP, null, form({ userId: "m" }))).toEqual({ tone: "error", message: "Only organizers can do that." });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("makes a new invite link", async () => {
    service.resetGroupInvite.mockResolvedValue({ ok: true });
    expect(await actions.resetInviteAction(GROUP, null, form())).toEqual({ tone: "ok", message: "New link ready. The old one no longer works." });
    expect(service.resetGroupInvite).toHaveBeenCalledWith({ groupId: GROUP, userId: "organizer" });
  });

  it("validates an edit before saving it", async () => {
    expect((await actions.editGroupAction(GROUP, null, form({ name: "", kind: "club" })))?.tone).toBe("error");
    expect(service.editMyGroup).not.toHaveBeenCalled();

    service.editMyGroup.mockResolvedValue({ ok: true });
    expect(await actions.editGroupAction(GROUP, null, form({ name: "Thursday 7s", kind: "club", area: "Bole" }))).toEqual({ tone: "ok", message: "Saved." });
    expect(service.editMyGroup).toHaveBeenCalledWith({ groupId: GROUP, userId: "organizer", input: { name: "Thursday 7s", kind: "club", area: "Bole" } });
  });

  it("leaves the group and goes back to the list, or explains why not", async () => {
    service.leaveMyGroup.mockResolvedValue({ ok: false, reason: "last-organizer" });
    expect(await actions.leaveGroupAction(GROUP, null, form())).toEqual({ tone: "error", message: "Make someone else an organizer before you leave." });
    service.leaveMyGroup.mockResolvedValue({ ok: true });
    await expect(actions.leaveGroupAction(GROUP, null, form())).rejects.toThrow("redirect:/my-groups");
  });

  it("deletes only after the box is ticked", async () => {
    expect(await actions.deleteGroupAction(GROUP, null, form())).toEqual({ tone: "error", message: "Tick the box to confirm." });
    expect(service.deleteMyGroup).not.toHaveBeenCalled();
    service.deleteMyGroup.mockResolvedValue({ ok: true });
    await expect(actions.deleteGroupAction(GROUP, null, form({ confirm: "yes" }))).rejects.toThrow("redirect:/my-groups");
    expect(service.deleteMyGroup).toHaveBeenCalledWith({ groupId: GROUP, userId: "organizer" });
  });
});

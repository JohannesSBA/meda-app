// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const joinGroup = vi.fn();
/** Set to act as an admin viewing Meda as this person (issue #80). */
const blockedWhileViewingAs = vi.hoisted(() => vi.fn<() => Promise<string | null>>(async () => null));
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/groups/service", () => ({ joinGroup }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { joinGroupAction } = await import("@/app/(app)/join/[code]/actions");
const CODE = "0123456789abcdef0123456789abcdef";

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "player", name: "Tirunesh", email: "t@example.com" });
});

describe("joinGroupAction", () => {
  it("tries no more codes after too many", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await joinGroupAction(CODE)).toEqual({ error: "Wait" });
    expect(refusedByLimit).toHaveBeenCalledWith("joinGroup", { account: expect.any(String) });
    expect(joinGroup).not.toHaveBeenCalled();
  });

  it("joins nothing while an admin views Meda as the person (MED-50)", async () => {
    blockedWhileViewingAs.mockResolvedValueOnce("Viewing");
    expect(await joinGroupAction(CODE)).toEqual({ error: "Viewing" });
    expect(joinGroup).not.toHaveBeenCalled();
  });

  it("joins the group as the signed-in person and opens it", async () => {
    joinGroup.mockResolvedValue({ ok: true, groupId: "g1" });
    await expect(joinGroupAction(CODE)).rejects.toThrow("redirect:/my-groups/g1");
    expect(joinGroup).toHaveBeenCalledWith({ code: CODE, user: { id: "player" }, now: expect.any(Date) });
  });

  it("says the link doesn't work when the code is wrong or was replaced", async () => {
    joinGroup.mockResolvedValue({ ok: false, reason: "invalid" });
    expect(await joinGroupAction(CODE)).toEqual({ error: "This invite link doesn't work" });
  });

  it("sends signed-out people to sign in without joining", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(joinGroupAction(CODE)).rejects.toThrow("redirect:/auth/sign-in");
    expect(joinGroup).not.toHaveBeenCalled();
  });
});

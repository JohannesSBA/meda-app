// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const joinGroup = vi.fn();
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
  it("joins the group as the signed-in person and opens it", async () => {
    joinGroup.mockResolvedValue({ ok: true, groupId: "g1" });
    await expect(joinGroupAction(CODE)).rejects.toThrow("redirect:/my-groups/g1");
    expect(joinGroup).toHaveBeenCalledWith({ code: CODE, user: { id: "player", name: "Tirunesh" }, now: expect.any(Date) });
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

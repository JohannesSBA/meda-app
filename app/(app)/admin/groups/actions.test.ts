// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdmin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin/access", () => ({ isAdmin }));
const signedInUser = vi.fn();
const verifyGroup = vi.fn();
const redirect = vi.fn((to: string) => {
  throw new Error(`redirected to ${to}`);
});
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/groups/service", () => ({ verifyGroup }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect, notFound }));

const { unverifyGroupAction, verifyGroupAction } = await import("@/app/(app)/admin/groups/actions");

const GROUP = "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f";
function form(extra: Record<string, string> = {}): FormData {
  const data = new FormData();
  data.set("groupId", GROUP);
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  isAdmin.mockImplementation(async (id: string) => id === "admin-1");
  signedInUser.mockResolvedValue({ id: "admin-1" });
  verifyGroup.mockResolvedValue({ ok: true });
});

describe("admin group verification", () => {
  it("verifies as the signed-in admin and returns to the same search and page", async () => {
    await expect(verifyGroupAction(form({ q: "runners", page: "2", name: "Kirkos runners" }))).rejects.toThrow(
      "redirected to /admin/groups?notice=verified&q=runners&page=2",
    );
    expect(verifyGroup).toHaveBeenCalledWith({ groupId: GROUP, adminId: "admin-1", verified: true, reviewedName: "Kirkos runners", now: expect.any(Date) });
  });

  it("removes the badge, and says when the group is gone", async () => {
    await expect(unverifyGroupAction(form())).rejects.toThrow("redirected to /admin/groups?notice=unverified");
    expect(verifyGroup).toHaveBeenCalledWith(expect.objectContaining({ verified: false }));
    verifyGroup.mockResolvedValue({ ok: false, reason: "no-group" });
    await expect(verifyGroupAction(form({ page: "1" }))).rejects.toThrow("redirected to /admin/groups?notice=no-group");
  });

  it("is a 404 for organizers, members and signed-out people", async () => {
    signedInUser.mockResolvedValue({ id: "organizer" });
    await expect(verifyGroupAction(form())).rejects.toThrow("not found");
    signedInUser.mockResolvedValue(null);
    await expect(unverifyGroupAction(form())).rejects.toThrow("not found");
    expect(verifyGroup).not.toHaveBeenCalled();
  });
});

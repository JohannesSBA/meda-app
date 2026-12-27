// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const inviteStaffAction = vi.fn();
const withdrawInviteAction = vi.fn();
const leaveIfSetupIsOff = vi.fn();
const blocked = vi.fn();
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/app/(partner)/partner/settings/actions", () => ({ inviteStaffAction, withdrawInviteAction }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/organizations/setup-service", () => ({ leaveIfSetupIsOff }));

const { inviteFromSetupAction, withdrawFromSetupAction } = await import("@/app/(setup)/partner/setup/team-actions");

beforeEach(() => vi.resetAllMocks());

it("invites and withdraws as Settings does (MED-79)", async () => {
  inviteStaffAction.mockResolvedValue({ notice: "sent" });
  withdrawInviteAction.mockResolvedValue({ notice: "withdrawn" });
  const form = new FormData();
  expect(await inviteFromSetupAction(null, form)).toEqual({ notice: "sent" });
  expect(inviteStaffAction).toHaveBeenCalledWith(null, form);
  expect(await withdrawFromSetupAction("invite")).toEqual({ notice: "withdrawn" });
  expect(withdrawInviteAction).toHaveBeenCalledWith("invite");
});

it("does neither once the wizard is off", async () => {
  leaveIfSetupIsOff.mockRejectedValue(new Error("redirected"));
  await expect(inviteFromSetupAction(null, new FormData())).rejects.toThrow("redirected");
  await expect(withdrawFromSetupAction("invite")).rejects.toThrow("redirected");
  expect(inviteStaffAction).not.toHaveBeenCalled();
  expect(withdrawInviteAction).not.toHaveBeenCalled();
});

it("does neither for an admin viewing as the owner", async () => {
  blocked.mockResolvedValue("Viewing as someone.");
  expect(await inviteFromSetupAction(null, new FormData())).toEqual({ error: "Viewing as someone." });
  expect(await withdrawFromSetupAction("invite")).toEqual({ error: "Viewing as someone." });
  expect(inviteStaffAction).not.toHaveBeenCalled();
  expect(withdrawInviteAction).not.toHaveBeenCalled();
});

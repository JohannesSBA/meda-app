// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const neon = { updateUser: vi.fn(), changePassword: vi.fn(), deleteUser: vi.fn() };
const forgetCachedSession = vi.fn();
const forgetSession = vi.fn();
const deleteAuthUser = vi.fn();
const readNeonAdminConfig = vi.fn((env: Record<string, string | undefined>) => ({ apiKey: env.NEON_API_KEY }));
vi.mock("@/lib/auth/server", () => ({ getAuth: () => neon }));
vi.mock("@/lib/auth/session-cache", () => ({ forgetCachedSession, forgetSession }));
vi.mock("@/lib/auth/neon-admin", () => ({ deleteAuthUser, readNeonAdminConfig }));

const { changeAccountPassword, deleteAccount, renameAccount } = await import("@/lib/auth/account-settings");

const ok = { data: { status: true }, error: null };
const failed = { data: null, error: { code: "invalid_credentials", status: 400 } };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("renameAccount", () => {
  it("renames and drops the cached account", async () => {
    neon.updateUser.mockResolvedValue(ok);
    expect(await renameAccount("Abebe Bikila")).toEqual({ ok: true });
    expect(neon.updateUser).toHaveBeenCalledWith({ name: "Abebe Bikila" });
    expect(forgetCachedSession).toHaveBeenCalledOnce();
  });

  it("keeps the cache when Neon refuses", async () => {
    neon.updateUser.mockResolvedValue(failed);
    expect(await renameAccount("x")).toEqual({ ok: false, code: "invalid_credentials", status: 400 });
    expect(forgetCachedSession).not.toHaveBeenCalled();
  });
});

describe("changeAccountPassword", () => {
  it("signs out other devices", async () => {
    neon.changePassword.mockResolvedValue(ok);
    expect(await changeAccountPassword("old-secret", "new-secret")).toEqual({ ok: true });
    expect(neon.changePassword).toHaveBeenCalledWith({
      currentPassword: "old-secret",
      newPassword: "new-secret",
      revokeOtherSessions: true,
    });
  });
});

describe("deleteAccount", () => {
  beforeEach(() => {
    vi.stubEnv("NEON_API_KEY", "key");
  });

  it("checks the password without changing it, then deletes through Neon's API and signs out", async () => {
    neon.changePassword.mockResolvedValue(ok);
    expect(await deleteAccount("user-me", "secret")).toEqual({ ok: true });
    expect(neon.changePassword).toHaveBeenCalledWith({
      currentPassword: "secret",
      newPassword: "secret",
      revokeOtherSessions: false,
    });
    expect(deleteAuthUser).toHaveBeenCalledWith({ apiKey: "key" }, "user-me");
    expect(forgetSession).toHaveBeenCalledOnce();
    expect(neon.deleteUser).not.toHaveBeenCalled();
  });

  it("deletes nothing when the password is wrong", async () => {
    neon.changePassword.mockResolvedValue(failed);
    expect(await deleteAccount("user-me", "wrong")).toEqual({ ok: false, code: "invalid_credentials", status: 400 });
    expect(deleteAuthUser).not.toHaveBeenCalled();
    expect(forgetSession).not.toHaveBeenCalled();
  });

  it("checks the settings before touching the account", async () => {
    readNeonAdminConfig.mockImplementationOnce(() => {
      throw new Error("Deleting accounts needs NEON_API_KEY");
    });
    await expect(deleteAccount("user-me", "secret")).rejects.toThrow(/NEON_API_KEY/);
    expect(neon.changePassword).not.toHaveBeenCalled();
  });

  it("keeps the person signed in when Neon's API fails", async () => {
    neon.changePassword.mockResolvedValue(ok);
    deleteAuthUser.mockRejectedValueOnce(new Error("HTTP 500"));
    await expect(deleteAccount("user-me", "secret")).rejects.toThrow("HTTP 500");
    expect(forgetSession).not.toHaveBeenCalled();
  });
});

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const neon = { updateUser: vi.fn(), changePassword: vi.fn(), deleteUser: vi.fn() };
const forgetCachedSession = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getAuth: () => neon }));
vi.mock("@/lib/auth/session-cache", () => ({ forgetCachedSession }));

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
  it("passes the password and Neon's answer", async () => {
    neon.deleteUser.mockResolvedValue(failed);
    expect(await deleteAccount("secret")).toEqual({ ok: false, code: "invalid_credentials", status: 400 });
    expect(neon.deleteUser).toHaveBeenCalledWith({ password: "secret" });
    expect(forgetCachedSession).not.toHaveBeenCalled();
  });

  it("drops the cached account once the account is gone", async () => {
    neon.deleteUser.mockResolvedValue(ok);
    expect(await deleteAccount("secret")).toEqual({ ok: true });
    expect(forgetCachedSession).toHaveBeenCalledOnce();
  });
});

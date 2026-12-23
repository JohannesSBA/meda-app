// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { APIError } from "better-auth/api";

const api = { updateUser: vi.fn(), changePassword: vi.fn(), verifyPassword: vi.fn(), signOut: vi.fn() };
const isAttemptAllowed = vi.fn();
const requestHeaders = new Headers({ cookie: "session" });
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("@/lib/auth/server", () => ({ getAuth: () => ({ api }) }));
vi.mock("@/lib/auth/attempts", () => ({ isAttemptAllowed }));

const { changeAccountPassword, confirmPassword, renameAccount, setAccountImage, signOut } = await import("@/lib/auth/account-settings");

const user = { id: "me", name: "Abebe", email: "abebe@example.com", createdAt: new Date() };

beforeEach(() => {
  vi.clearAllMocks();
  isAttemptAllowed.mockResolvedValue(true);
});

describe("the signed-in person's account", () => {
  it("changes the name, the picture, and takes the picture away", async () => {
    expect(await renameAccount("Abebe Bikila")).toMatchObject({ ok: true });
    await setAccountImage("/picture");
    await setAccountImage(null);
    expect(api.updateUser.mock.calls).toEqual([{ name: "Abebe Bikila" }, { image: "/picture" }, { image: null }].map((body) => [{ body, headers: requestHeaders }]));
  });

  it("changes the password and signs out other devices", async () => {
    expect(await changeAccountPassword(user, { currentPassword: "old-secret", newPassword: "new-secret" })).toMatchObject({ ok: true });
    expect(api.changePassword).toHaveBeenCalledWith({ body: { currentPassword: "old-secret", newPassword: "new-secret", revokeOtherSessions: true }, headers: requestHeaders });
  });

  it("says why a password was refused", async () => {
    api.verifyPassword.mockRejectedValue(new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD", message: "Invalid password" }));
    expect(await confirmPassword(user, "wrong")).toEqual({ ok: false, code: "INVALID_PASSWORD", status: 400 });
  });

  it("stops guessing at the current password", async () => {
    isAttemptAllowed.mockResolvedValue(false);
    expect(await confirmPassword(user, "guess")).toEqual({ ok: false, code: "TOO_MANY_TRIES" });
    expect(await changeAccountPassword(user, { currentPassword: "guess", newPassword: "new-secret" })).toEqual({ ok: false, code: "TOO_MANY_TRIES" });
    expect(isAttemptAllowed).toHaveBeenCalledWith("confirmPassword", user.email);
    expect(api.verifyPassword).not.toHaveBeenCalled();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it("passes on failures that aren't a refusal", async () => {
    api.signOut.mockRejectedValue(new Error("database down"));
    await expect(signOut()).rejects.toThrow("database down");
  });
});

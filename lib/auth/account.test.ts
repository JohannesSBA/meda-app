// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const updateUser = vi.fn();
const forgetCachedSession = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getAuth: () => ({ updateUser }) }));
vi.mock("@/lib/auth/session-cache", () => ({ forgetCachedSession }));

const { setAccountImage } = await import("@/lib/auth/account");

describe("setAccountImage", () => {
  beforeEach(() => {
    updateUser.mockReset();
    forgetCachedSession.mockReset();
  });

  it("updates the picture and drops the cached account", async () => {
    updateUser.mockResolvedValue({ data: { status: true }, error: null });
    expect(await setAccountImage("/api/profile-pictures/u?v=1")).toEqual({ ok: true });
    expect(updateUser).toHaveBeenCalledWith({ image: "/api/profile-pictures/u?v=1" });
    expect(forgetCachedSession).toHaveBeenCalledOnce();
  });

  it("passes on Neon's error and keeps the cache", async () => {
    updateUser.mockResolvedValue({ data: null, error: { code: "UNAUTHORIZED", status: 401 } });
    expect(await setAccountImage(null)).toEqual({ ok: false, code: "UNAUTHORIZED", status: 401 });
    expect(forgetCachedSession).not.toHaveBeenCalled();
  });
});

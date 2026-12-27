// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const keepWithinDeviceLimit = vi.hoisted(() => vi.fn());
const takeReturnPath = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
vi.mock("@/lib/auth/server", () => ({ AFTER_SIGN_IN_PATH: "/dashboard" }));
vi.mock("@/lib/auth/return-cookie", () => ({ takeReturnPath }));
vi.mock("@/lib/devices/queries", () => ({ keepWithinDeviceLimit, deviceLimitFor: vi.fn(), listDevices: vi.fn(), signOutDevices: vi.fn(), signOutStaffMember: vi.fn() }));

const { finishSignIn } = await import("@/lib/devices/service");

describe("finishSignIn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    takeReturnPath.mockImplementation(async (fallback: string) => fallback);
    keepWithinDeviceLimit.mockResolvedValue([]);
  });

  it("goes where the person was headed when nothing was signed out", async () => {
    takeReturnPath.mockResolvedValue("/my-events?view=past");
    expect(await finishSignIn("token-1")).toBe("/my-events?view=past");
    expect(keepWithinDeviceLimit).toHaveBeenCalledWith("db", { token: "token-1", now: expect.any(Date) });
  });

  it("first says which devices were signed out, and remembers where the person was headed", async () => {
    keepWithinDeviceLimit.mockResolvedValue([{ id: "a", device: "phone-chrome" }, { id: "b", device: null }]);
    takeReturnPath.mockResolvedValue("/my-events?view=past");
    const url = new URL(await finishSignIn("token-1"), "https://meda.example");
    expect(url.pathname).toBe("/auth/device-limit");
    expect(url.searchParams.getAll("out")).toEqual(["phone-chrome", "unknown"]);
    expect(url.searchParams.get("next")).toBe("/my-events?view=past");
  });
});

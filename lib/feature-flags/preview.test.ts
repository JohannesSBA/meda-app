// @vitest-environment node
import { expect, it, vi } from "vitest";
const user = vi.hoisted(() => vi.fn());
const enabled = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: user }));
vi.mock("@/lib/feature-flags/service", () => ({ featureEnabled: enabled }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
const { GET } = await import("@/app/api/feature-flags/preview/route");
it("authenticates direct calls and checks current flag state independently of the UI", async () => {
  user.mockResolvedValue(null);
  expect((await GET()).status).toBe(401);
  expect(enabled).not.toHaveBeenCalled();
  user.mockResolvedValue({ id: "regular" });
  enabled.mockResolvedValue(false);
  expect((await GET()).status).toBe(503);
  enabled.mockResolvedValue(true);
  expect(await (await GET()).json()).toEqual({ available: true });
  enabled.mockResolvedValue(false);
  expect((await GET()).status).toBe(503);
});

// @vitest-environment node
import { expect, it, vi } from "vitest";
const featureEnabled = vi.hoisted(() => vi.fn());
vi.mock("@/lib/feature-flags/service", () => ({ featureEnabled }));
const { runWithFeature } = await import("@/lib/feature-flags/guard");
it("never invokes protected code when off and preserves failures when enabled", async () => {
  const operation = vi.fn(async () => "result");
  featureEnabled.mockResolvedValue(false);
  expect(await runWithFeature("feature_flags_demo", operation)).toEqual({ ok: false, reason: "feature-disabled" });
  expect(operation).not.toHaveBeenCalled();
  featureEnabled.mockResolvedValue(true);
  expect(await runWithFeature("feature_flags_demo", operation)).toEqual({ ok: true, value: "result" });
  await expect(runWithFeature("feature_flags_demo", async () => { throw new Error("permission denied"); })).rejects.toThrow("permission denied");
});

// @vitest-environment node
import { expect, it, vi } from "vitest";
const change = vi.hoisted(() => vi.fn());
const revalidate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/feature-flags/manage", () => ({ changeFeatureFlag: change }));
vi.mock("next/cache", () => ({ revalidatePath: revalidate }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("not found"); }, unstable_rethrow: () => {} }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
const { changeFeatureFlagAction } = await import("@/app/(app)/admin/feature-flags/actions");
it("validates form input, refreshes confirmed values, reports conflict, and never claims failed writes succeeded", async () => {
  const form = new FormData();
  form.set("key", "chapa_payments"); form.set("enabled", "true"); form.set("version", "2");
  change.mockResolvedValue({ ok: true });
  expect(await changeFeatureFlagAction(null, form)).toEqual({ status: "saved" });
  expect(change).toHaveBeenCalledWith({ key: "chapa_payments", enabled: true, version: 2 });
  expect(revalidate).toHaveBeenCalledWith("/admin/feature-flags");
  change.mockResolvedValue({ ok: false, reason: "conflict" });
  expect(await changeFeatureFlagAction(null, form)).toEqual({ status: "conflict" });
  change.mockRejectedValue(new Error("database failed"));
  expect(await changeFeatureFlagAction(null, form)).toEqual({ status: "error" });
  change.mockResolvedValue({ ok: false, reason: "forbidden" });
  await expect(changeFeatureFlagAction(null, form)).rejects.toThrow("not found");
});

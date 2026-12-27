import { expect, it } from "vitest";
import { isFeatureKey, parseClientFlags, parseFlagChange } from "@/lib/feature-flags/rules";
it("accepts only reviewed own registry keys and exact boolean changes with integer versions", () => {
  expect(isFeatureKey("__proto__")).toBe(false);
  expect(parseFlagChange({ key: "chapa_payments", enabled: true, version: 0 })).toEqual({ key: "chapa_payments", enabled: true, version: 0 });
  for (const value of [null, {}, { key: "x", enabled: true, version: 0 }, { key: "chapa_payments", enabled: "false", version: 0 }, { key: "chapa_payments", enabled: true, version: -1 }]) expect(parseFlagChange(value)).toBeNull();
});
it("fails closed on unknown or malformed client values", () => {
  expect(parseClientFlags({ chapa_payments: "true", other: true })).toEqual({});
  expect(parseClientFlags({ chapa_payments: true })).toEqual({ chapa_payments: true });
  expect(parseClientFlags(null)).toEqual({});
});

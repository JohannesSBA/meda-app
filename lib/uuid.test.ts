import { describe, expect, it } from "vitest";
import { isUuid } from "@/lib/uuid";

describe("isUuid", () => {
  it("accepts UUIDs in either case", () => {
    expect(isUuid("3f2b8c1e-9d4a-4b6e-8f00-1234567890ab")).toBe(true);
    expect(isUuid("3F2B8C1E-9D4A-4B6E-8F00-1234567890AB")).toBe(true);
  });

  it("refuses anything else", () => {
    for (const value of ["", "abc", "3f2b8c1e-9d4a-4b6e-8f00-1234567890a", "3f2b8c1e-9d4a-4b6e-8f00-1234567890abz", 42, null, undefined]) {
      expect(isUuid(value)).toBe(false);
    }
  });
});

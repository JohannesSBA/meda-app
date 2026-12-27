import { describe, expect, it } from "vitest";
import { makeBackupCodes, readSecondStepCode } from "@/lib/auth/second-step-codes";

describe("second-step codes (MED-44)", () => {
  it("makes ten different backup codes that can be typed back", () => {
    const codes = makeBackupCodes();
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) {
      expect(code).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/);
      expect(readSecondStepCode(` ${code.toUpperCase().replace("-", " ")} `)).toEqual({ kind: "backup", value: code });
    }
  });

  it("reads an app's code however it was spaced", () => {
    expect(readSecondStepCode("123 456")).toEqual({ kind: "app", value: "123456" });
  });

  it.each([null, undefined, "", "12345", "1234567", "k7m2p-x9qr", "k7m2p-x9qr!"])("refuses %s", (typed) => {
    expect(readSecondStepCode(typed)).toBeNull();
  });
});

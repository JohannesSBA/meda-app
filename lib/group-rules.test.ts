import { describe, expect, it } from "vitest";
import { GROUP_KINDS, isGroupKind } from "@/lib/group-rules";

describe("isGroupKind", () => {
  it("accepts every known kind and nothing else", () => {
    for (const kind of GROUP_KINDS) expect(isGroupKind(kind)).toBe(true);
    expect(isGroupKind("league")).toBe(false);
    expect(isGroupKind("")).toBe(false);
  });
});

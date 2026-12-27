import { describe, expect, it } from "vitest";
import { GROUP_KINDS, isGroupKind, parseNewGroup } from "@/lib/groups/rules";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("isGroupKind", () => {
  it("accepts every known kind and nothing else", () => {
    for (const kind of GROUP_KINDS) expect(isGroupKind(kind)).toBe(true);
    expect(isGroupKind("league")).toBe(false);
    expect(isGroupKind("")).toBe(false);
  });
});

describe("parseNewGroup", () => {
  it("accepts a name, a kind and an optional area, tidying spaces", () => {
    expect(parseNewGroup(form({ name: "  Bole   Tuesday futsal ", kind: "pickup", area: " Bole " }))).toEqual({
      ok: true,
      input: { name: "Bole Tuesday futsal", kind: "pickup", area: "Bole" },
    });
    expect(parseNewGroup(form({ name: "Lions", kind: "team" }))).toEqual({
      ok: true,
      input: { name: "Lions", kind: "team", area: "" },
    });
  });

  it("explains what's wrong", () => {
    expect(parseNewGroup(form({ name: " ", kind: "team" }))).toEqual({ ok: false, error: "Give the group a name.", field: "name" });
    expect(parseNewGroup(form({ name: "x".repeat(61), kind: "team" }))).toMatchObject({ ok: false });
    expect(parseNewGroup(form({ name: "Lions", kind: "league" }))).toEqual({
      ok: false,
      error: "Choose what kind of group it is.",
      field: "kind",
    });
    expect(parseNewGroup(form({ name: "Lions", kind: "team", area: "y".repeat(61) }))).toMatchObject({ ok: false });
  });
});

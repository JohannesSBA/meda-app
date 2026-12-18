import { describe, expect, it } from "vitest";
import { categoryOf, EVENT_CATEGORIES, EVENT_KINDS, isEventKind } from "@/lib/events/categories";

describe("event categories", () => {
  it("gives every type exactly one category", () => {
    expect(new Set(EVENT_KINDS).size).toBe(EVENT_KINDS.length);
    expect(EVENT_KINDS).toHaveLength(EVENT_CATEGORIES.reduce((total, category) => total + category.kinds.length, 0));
  });

  it("covers more than football", () => {
    expect(EVENT_CATEGORIES.map((category) => category.id)).toEqual(
      expect.arrayContaining(["football", "running", "wellness", "social", "culture", "learning"]),
    );
  });

  it("finds a type's category, and files unknown types under something else", () => {
    expect(categoryOf("5-a-side").label).toBe("Football");
    expect(categoryOf("Yoga").label).toBe("Fitness and wellness");
    expect(categoryOf("Group run").id).toBe("running");
    expect(categoryOf("League match").id).toBe("other");
  });

  it("knows which values are types", () => {
    expect(isEventKind("Concert")).toBe(true);
    expect(isEventKind("Quidditch")).toBe(false);
  });
});

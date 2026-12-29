import { describe, expect, it } from "vitest";
import { categoryName, categoryOf, EVENT_CATEGORIES, EVENT_KINDS, isEventKind, kindName, kindsNamed } from "@/lib/events/categories";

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

describe("category and type names", () => {
  const ETHIOPIC = /[\u1200-\u137F]/;

  it("names every category and type in Amharic", () => {
    for (const category of EVENT_CATEGORIES) {
      expect(categoryName(category, "am"), category.id).toMatch(ETHIOPIC);
      expect(categoryName(category, "en")).toBe(category.label);
    }
    for (const kind of EVENT_KINDS) {
      expect(kindName(kind, "am"), kind).toMatch(ETHIOPIC);
      expect(kindName(kind, "en")).toBe(kind);
    }
  });

  it("shows a type it doesn't know as it was saved", () => {
    expect(kindName("Quidditch", "am")).toBe("Quidditch");
  });
});

describe("kindsNamed", () => {
  it("finds the stored types behind a translated name or part of one", () => {
    expect(kindsNamed("ዮጋ")).toEqual(["Yoga"]);
    expect(kindsNamed("ሩጫ")).toEqual(["Group run", "Long run", "Race"]);
    expect(kindsNamed("")).toEqual([]);
    expect(kindsNamed("yoga")).toEqual([]);
  });
});

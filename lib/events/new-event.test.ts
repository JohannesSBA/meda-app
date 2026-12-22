import { describe, expect, it } from "vitest";
import { etbToSantim, parseNewEvent, parseVisibility } from "@/lib/events/new-event";

const NOW = new Date("2026-12-18T09:00:00Z");

function form(overrides: Record<string, string> = {}): FormData {
  const values: Record<string, string> = {
    title: "  Friday   night 5-a-side ",
    kind: "5-a-side",
    venue: "Bole community pitch",
    area: "Bole",
    latitude: "8.9935",
    longitude: "38.7861",
    date: "2026-12-19",
    time: "16:00",
    durationMinutes: "90",
    priceEtb: "150",
    capacity: "10",
    ...overrides,
  };
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("parseNewEvent", () => {
  it("turns a valid form into an event in UTC and santim", () => {
    const parsed = parseNewEvent(form(), NOW);
    expect(parsed).toEqual({
      ok: true,
      input: {
        title: "Friday night 5-a-side",
        kind: "5-a-side",
        venue: "Bole community pitch",
        area: "Bole",
        latitude: 8.9935,
        longitude: 38.7861,
        startsAt: new Date("2026-12-19T13:00:00Z"),
        durationMinutes: 90,
        priceSantim: 15000,
        capacity: 10,
      },
    });
  });

  it("treats an empty price as free", () => {
    const parsed = parseNewEvent(form({ priceEtb: "" }), NOW);
    expect(parsed.ok && parsed.input.priceSantim).toBe(0);
  });

  it("explains every bad field at once and keeps what was typed", () => {
    const parsed = parseNewEvent(
      form({ title: "", kind: "Quidditch", venue: "", area: "", latitude: "", longitude: "", durationMinutes: "7", priceEtb: "-5", capacity: "1" }),
      NOW,
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(Object.keys(parsed.state.errors).sort()).toEqual(
      ["area", "capacity", "durationMinutes", "kind", "latitude", "priceEtb", "title", "venue"].sort(),
    );
    expect(parsed.state.values.kind).toBe("Quidditch");
  });

  it("refuses a start in the past or too soon, and dates that don't exist", () => {
    const soon = parseNewEvent(form({ date: "2026-12-18", time: "12:10" }), NOW); // 09:10 UTC, 10 min away
    expect(!soon.ok && soon.state.errors.date).toMatch(/15 minutes/);
    const fake = parseNewEvent(form({ date: "2026-02-30" }), NOW);
    expect(!fake.ok && fake.state.errors.date).toMatch(/doesn't exist/);
    // Editing leaves the lead check to decideEventEdit, which knows the current start.
    expect(parseNewEvent(form({ date: "2026-12-18", time: "12:10" }), NOW, { editing: true }).ok).toBe(true);
    const noTime = parseNewEvent(form({ time: "" }), NOW);
    expect(!noTime.ok && noTime.state.errors.time).toBeTruthy();
  });

  it("refuses prices and names over the limits", () => {
    const parsed = parseNewEvent(form({ priceEtb: "100001", title: "x".repeat(81) }), NOW);
    expect(!parsed.ok && parsed.state.errors.priceEtb).toMatch(/under 100,000 ETB/);
    expect(!parsed.ok && parsed.state.errors.title).toMatch(/under 80/);
  });
});

describe("etbToSantim", () => {
  it("reads whole and decimal birr", () => {
    expect(etbToSantim("150")).toBe(15000);
    expect(etbToSantim("150.5")).toBe(15050);
    expect(etbToSantim("0.05")).toBe(5);
  });

  it("refuses anything else", () => {
    for (const value of ["-1", "1.234", "abc", "", "1e3", " 5"]) expect(etbToSantim(value), value).toBeNull();
  });
});

describe("parseVisibility", () => {
  it("reads the three choices and nothing else", () => {
    for (const visibility of ["private", "link", "public"]) expect(parseVisibility(form({ visibility }))).toBe(visibility);
    expect(parseVisibility(form())).toBeUndefined();
    expect(parseVisibility(form({ visibility: "everyone" }))).toBeUndefined();
  });
});

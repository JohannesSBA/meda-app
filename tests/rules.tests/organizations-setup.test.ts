import { describe, expect, it } from "vitest";
import { isPartnerOffer, isSetupOpen, isSetupStep, openStep, setupList, stepBeside, stepsFor, type Setup } from "@/lib/organizations/setup-rules";

const FRESH: Setup = { isStarted: false, offers: null, done: [], skipped: [], closedAt: null, listHiddenAt: null };

describe("the steps of setting up a partner (MED-76)", () => {
  it("leaves pitches out for a partner that only runs events", () => {
    expect(stepsFor(null)).toEqual(["welcome", "pitches", "place", "team", "first"]);
    expect(stepsFor("both")).toEqual(stepsFor("pitches"));
    expect(stepsFor("events")).toEqual(["welcome", "place", "team", "first"]);
  });

  it("goes on at the first step neither done nor skipped", () => {
    expect(openStep(FRESH)).toBe("welcome");
    expect(openStep({ offers: "pitches", done: ["welcome", "place"], skipped: ["pitches"] })).toBe("team");
    expect(openStep({ offers: "events", done: ["welcome"], skipped: [] })).toBe("place");
    expect(openStep({ offers: "events", done: ["welcome", "place", "first"], skipped: ["team"] })).toBeNull();
  });

  it("knows the step on either side", () => {
    expect(stepBeside("welcome", "events", 1)).toBe("place");
    expect(stepBeside("place", "both", -1)).toBe("pitches");
    expect(stepBeside("welcome", null, -1)).toBeNull();
    expect(stepBeside("first", null, 1)).toBeNull();
  });

  it("is over once closed or once nothing is left", () => {
    expect(isSetupOpen(FRESH)).toBe(true);
    expect(isSetupOpen({ ...FRESH, isStarted: true, closedAt: new Date() })).toBe(false);
    expect(isSetupOpen({ ...FRESH, isStarted: true, offers: "events", done: ["welcome", "place", "team", "first"] })).toBe(false);
  });

  it("never starts for a partner that already works with Meda, but goes on for one that began", () => {
    expect(isSetupOpen({ ...FRESH, done: ["pitches"] })).toBe(false);
    expect(isSetupOpen({ ...FRESH, done: ["first"] })).toBe(false);
    expect(isSetupOpen({ ...FRESH, done: ["place"] })).toBe(true);
    expect(isSetupOpen({ ...FRESH, isStarted: true, offers: "both", done: ["welcome", "pitches"] })).toBe(true);
  });

  it("recognizes a step and an answer from the browser", () => {
    expect([isSetupStep("team"), isSetupStep("bank")]).toEqual([true, false]);
    expect([isPartnerOffer("both"), isPartnerOffer("all"), isPartnerOffer(null)]).toEqual([true, false, false]);
  });
});

describe("the list of what's left (MED-81)", () => {
  const OFF = { isOn: false };
  const ON = { isOn: true };
  const left = (setup: Partial<Setup>, secondStep: { isOn: boolean } | null) => setupList({ ...FRESH, ...setup }, secondStep).map(({ item, isDone }) => `${isDone ? "+" : "-"}${item}`);

  it("ticks what the partner's data shows as done, and is gone once everything is", () => {
    const setup = { isStarted: true, offers: "events" as const, done: ["welcome", "team"] as const, skipped: ["place", "first"] as const };
    expect(left(setup, OFF)).toEqual(["+welcome", "-place", "+team", "-first", "-second-step"]);
    expect(left({ ...setup, done: ["welcome", "place", "team", "first"] }, OFF)).toEqual(["+welcome", "+place", "+team", "+first", "-second-step"]);
    expect(left({ ...setup, done: ["welcome", "place", "team", "first"] }, ON)).toEqual([]);
    expect(left({ ...setup, done: ["welcome", "place", "team", "first"] }, null)).toEqual([]);
  });

  it("takes just me for an answer", () => {
    expect(left({ isStarted: true, offers: "events", done: ["welcome", "place"], skipped: ["team", "first"] }, ON)).toEqual(["+welcome", "+place", "-first", "+second-step"]);
  });

  it("shows a partner from before the wizard only what it needs", () => {
    expect(left({ done: ["pitches", "first"] }, ON)).toEqual(["-place", "+second-step"]);
    expect(left({ done: ["pitches", "place"] }, OFF)).toEqual(["-second-step"]);
    // Events have a place of their own.
    expect(left({ done: ["first"] }, ON)).toEqual([]);
  });
});

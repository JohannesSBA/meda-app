import { describe, expect, it } from "vitest";
import { isPartnerOffer, isSetupOpen, isSetupStep, openStep, stepBeside, stepsFor, type Setup } from "@/lib/organizations/setup-rules";

const FRESH: Setup = { isStarted: false, offers: null, done: [], skipped: [], closedAt: null };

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

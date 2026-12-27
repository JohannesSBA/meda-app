import { describe, expect, it } from "vitest";
import { setupProgress, stepStates } from "@/lib/organizations/setup-progress";
import type { Setup } from "@/lib/organizations/setup-rules";

const JOINED = new Date("2026-12-20T09:00:00Z");
const CLOSED = new Date("2026-12-22T09:00:00Z");
const setup = (values: Partial<Setup> = {}): Setup => ({ isStarted: false, offers: null, done: [], skipped: [], closedAt: null, listHiddenAt: null, ...values });

describe("setupProgress (MED-86)", () => {
  it("follows an owner from joining to the end", () => {
    expect(setupProgress(setup(), JOINED)).toEqual({ state: "joined", since: JOINED });
    expect(setupProgress(setup({ isStarted: true, offers: "both", done: ["welcome", "pitches"] }), JOINED)).toEqual({ state: "setting-up", step: "place", since: JOINED });
    expect(setupProgress(setup({ isStarted: true, offers: "both", done: ["welcome", "pitches", "place", "first"], skipped: ["team"], closedAt: CLOSED }), JOINED)).toEqual({ state: "set-up", missing: [], since: CLOSED });
  });

  it("says what is missing after someone put the rest off, also when they hid their list", () => {
    const later = setup({ isStarted: true, offers: "events", done: ["welcome"], closedAt: CLOSED, listHiddenAt: CLOSED });
    expect(setupProgress(later, JOINED)).toEqual({ state: "set-up", missing: ["place", "team", "first"], since: CLOSED });
  });

  it("counts a partner from before the wizard as set up, but for a pitch without a place", () => {
    expect(setupProgress(setup({ done: ["place", "first"] }), JOINED)).toEqual({ state: "set-up", missing: [], since: null });
    expect(setupProgress(setup({ done: ["pitches", "first"] }), JOINED)).toEqual({ state: "set-up", missing: ["place"], since: null });
  });

  it("tells done, skipped and open steps apart, and leaves out those the partner never gets", () => {
    expect(stepStates(setup({ isStarted: true, offers: "events", done: ["welcome", "team"], skipped: ["place", "team"] }))).toEqual([
      { step: "welcome", state: "done" },
      { step: "place", state: "skipped" },
      { step: "team", state: "done" },
      { step: "first", state: "open" },
    ]);
  });
});

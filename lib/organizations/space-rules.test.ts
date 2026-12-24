import { expect, it } from "vitest";
import { findClashes, parseSpaceName, SPACE_LIMITS, type Slot } from "@/lib/organizations/space-rules";

const slot = (title: string, time: string, durationMinutes = 60): Slot => ({ title, startsAt: new Date(`2026-12-24T${time}:00Z`), durationMinutes });

it("finds what is in the way, and lets one start as the other ends", () => {
  const taken = [slot("Morning", "09:00"), slot("Noon", "12:00", 30)];
  const clashing = (...slots: Slot[]) => findClashes(slots, taken).map((clash) => [clash.slot.title, clash.with.title]);
  expect(clashing(slot("After", "10:00"), slot("Before", "08:00"), slot("Later", "12:30"))).toEqual([]);
  expect(clashing(slot("Starts inside", "09:59"), slot("Ends inside", "08:01"), slot("Around", "11:00", 180), slot("Within", "12:10", 5))).toEqual([
    ["Starts inside", "Morning"],
    ["Ends inside", "Morning"],
    ["Around", "Noon"],
    ["Within", "Noon"],
  ]);
});

it("checks the slots against each other too", () => {
  const first = slot("First", "15:00");
  const second = slot("Second", "15:30");
  expect(findClashes([first, second], [])).toEqual([{ slot: second, with: first }]);
});

it("tidies a name and refuses an empty or long one", () => {
  expect(parseSpaceName("  Pitch \n 1 ")).toEqual({ ok: true, name: "Pitch 1" });
  expect(parseSpaceName(" ")).toEqual({ ok: false, reason: "required" });
  expect(parseSpaceName(null)).toEqual({ ok: false, reason: "required" });
  expect(parseSpaceName("x".repeat(SPACE_LIMITS.nameMax + 1))).toEqual({ ok: false, reason: "too-long" });
});

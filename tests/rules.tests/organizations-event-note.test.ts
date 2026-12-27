import { expect, it } from "vitest";
import { EVENT_NOTE_MAX, parseEventNote } from "@/lib/organizations/event-note-rules";

it("trims a note, counts line breaks once and refuses a long one", () => {
  expect(parseEventNote(" Far pitch\r\nBring bibs \r\n")).toBe("Far pitch\nBring bibs");
  expect(parseEventNote("  ")).toBe("");
  expect(parseEventNote(null)).toBe("");
  expect(parseEventNote("a\r\n".repeat(EVENT_NOTE_MAX / 2 - 1) + "ab")).toHaveLength(EVENT_NOTE_MAX);
  expect(parseEventNote("a".repeat(EVENT_NOTE_MAX + 1))).toBeNull();
});

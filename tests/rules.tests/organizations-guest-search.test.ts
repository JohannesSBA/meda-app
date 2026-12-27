import { expect, it } from "vitest";
import { guestSearch } from "@/lib/organizations/guest-search";

it("finds names by their words", () => {
  expect(guestSearch("Kebede worku")).toEqual({ words: ["kebede", "worku"], phoneDigits: null });
  expect(guestSearch("")).toEqual({ words: [], phoneDigits: null });
});

it.each([
  ["0911 23", "91123"],
  ["+251 911 23", "91123"],
  ["+251 (0)911-23", "91123"],
  ["00251 911", "911"],
  ["91123", "91123"],
  ["+1 312", "1312"],
])("reads %j as part of a phone number", (query, phoneDigits) => {
  expect(guestSearch(query).phoneDigits).toBe(phoneDigits);
});

it.each(["09", "+251", "team 911", "-"])("doesn't read %j as a phone number", (query) => {
  expect(guestSearch(query).phoneDigits).toBeNull();
});

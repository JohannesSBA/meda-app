import { describe, expect, it } from "vitest";
import { formatPhone, parsePhone } from "@/lib/people/phone";

describe("parsePhone", () => {
  it.each(["0911234567", "0911 23 45 67", "911-234-567", "+251911234567", "+251 (0)911 234 567", "251911234567", "00251911234567"])("reads %s as the same Ethiopian number", (typed) => {
    expect(parsePhone(typed)).toBe("+251911234567");
  });

  it("keeps landlines and foreign numbers", () => {
    expect(parsePhone("011 551 7700")).toBe("+251115517700");
    expect(parsePhone("+1 (312) 555-0100")).toBe("+13125550100");
  });

  it.each(["", "abc", "09112345", "+25191123456", "09112345678", "+251911234567890", "3125550100", "+0911234567"])("refuses %j", (typed) => {
    expect(parsePhone(typed)).toBeNull();
  });
});

it("shows Ethiopian numbers the local way", () => {
  expect(formatPhone("+251911234567")).toBe("0911 234 567");
  expect(formatPhone("+13125550100")).toBe("+13125550100");
});

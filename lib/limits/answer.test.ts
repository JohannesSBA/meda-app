// @vitest-environment node
import { describe, expect, it } from "vitest";
import { tooManyTriesMessage, tooManyTriesResponse } from "@/lib/limits/answer";

describe("the answer to too many tries", () => {
  it("says how long to wait, in both languages", () => {
    expect(tooManyTriesMessage(12)).toBe("Too many tries. Wait 12 minutes, then try again.");
    expect(tooManyTriesMessage(1)).toBe("Too many tries. Wait 1 minute, then try again.");
    expect(tooManyTriesMessage(12, "am")).toContain("12 ደቂቃ");
  });

  it("is a 429 that says when to come back, from a route", async () => {
    const response = tooManyTriesResponse(2);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
    expect(await response.json()).toEqual({ error: "Too many tries. Wait 2 minutes, then try again." });
  });
});

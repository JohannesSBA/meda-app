import { describe, expect, it } from "vitest";
import { REDACTED, redact, redactUrl } from "@/lib/errors/redact";

describe("redact", () => {
  it("hides passwords, tokens and keys at any depth", () => {
    expect(
      redact({
        email: "abebe@example.com",
        password: "hunter2",
        nested: { accessToken: "abc", apiKey: "k", Authorization: "Bearer x", otp: "1234" },
        list: [{ newPassword: "p" }],
      }),
    ).toEqual({
      email: "abebe@example.com",
      password: REDACTED,
      nested: { accessToken: REDACTED, apiKey: REDACTED, Authorization: REDACTED, otp: REDACTED },
      list: [{ newPassword: REDACTED }],
    });
  });

  it("keeps fields whose names only look a bit like secrets", () => {
    expect(redact({ footprint: 1, spinner: 2, eventId: "e1" })).toEqual({
      footprint: 1,
      spinner: 2,
      eventId: "e1",
    });
  });

  it("handles cycles, dates, errors, maps and non-JSON values", () => {
    const loop: Record<string, unknown> = { name: "loop" };
    loop.self = loop;
    expect(
      redact({
        loop,
        at: new Date("2026-12-17T10:00:00Z"),
        error: new TypeError("bad"),
        map: new Map<string, unknown>([["token", "t"], ["seat", 3]]),
        big: BigInt(5),
      }),
    ).toEqual({
      loop: { name: "loop", self: "[circular]" },
      at: "2026-12-17T10:00:00.000Z",
      error: { name: "TypeError", message: "bad" },
      map: { token: REDACTED, seat: 3 },
      big: "5",
    });
  });

  it("follows an error's causes down to the first one, with its code", () => {
    const refused = Object.assign(new Error("remaining connection slots are reserved"), { code: "53300", detail: "Tirunesh" });
    const error = new Error("Failed to get session", { cause: new Error("Failed query", { cause: refused }) });
    expect(redact(error)).toEqual({
      name: "Error",
      message: "Failed to get session",
      cause: { name: "Error", message: "Failed query", cause: { name: "Error", message: refused.message, code: "53300" } },
    });
  });

  it("survives a loop of causes", () => {
    const loop = new Error("loop");
    loop.cause = loop;
    expect(redact(loop)).toEqual({ name: "Error", message: "loop", cause: "[circular]" });
  });

  it("describes an invalid date instead of throwing", () => {
    expect(redact({ when: new Date("bad") })).toEqual({ when: "Invalid Date" });
  });

  it("returns primitives unchanged", () => {
    expect(redact("text")).toBe("text");
    expect(redact(null)).toBeNull();
  });
});

describe("redactUrl", () => {
  it("redacts sensitive query parameters and keeps the rest", () => {
    expect(redactUrl("/callback?token=SECRET123&page=2&tx_ref=abc")).toBe(
      "/callback?token=%5Bredacted%5D&page=2&tx_ref=abc",
    );
  });

  it("redacts what someone searched for", () => {
    expect(redactUrl("/partner/guests?q=Tirunesh&page=2")).toBe("/partner/guests?q=%5Bredacted%5D&page=2");
  });

  it("redacts every copy of a repeated parameter and drops the fragment", () => {
    expect(redactUrl("/reset?password=a&password=b#otp=1")).toBe("/reset?password=%5Bredacted%5D");
  });

  it("leaves a path without a query unchanged", () => {
    expect(redactUrl("/events/42")).toBe("/events/42");
  });
});

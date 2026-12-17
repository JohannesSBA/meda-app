import { describe, expect, it } from "vitest";
import { REDACTED, redact } from "@/lib/errors/redact";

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

  it("returns primitives unchanged", () => {
    expect(redact("text")).toBe("text");
    expect(redact(null)).toBeNull();
  });
});

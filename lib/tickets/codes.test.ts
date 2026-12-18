// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readTicketCode, readTicketSecret, ticketCode } from "@/lib/tickets/codes";

const secret = "a-ticket-secret-that-is-long-enough-123";
const bookingId = "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab";

describe("ticket codes", () => {
  it("round-trips a booking id", () => {
    const code = ticketCode(bookingId, secret);
    expect(code).toMatch(/^T1\.3f2b8c1e9d4a4b6e8f001234567890ab\.[A-Za-z0-9_-]{22}$/);
    expect(readTicketCode(code, secret)).toBe(bookingId);
    expect(readTicketCode(`  ${code}\n`, secret)).toBe(bookingId);
  });
  it("refuses a forged, edited or foreign code", () => {
    const code = ticketCode(bookingId, secret);
    expect(readTicketCode(code, "another-secret-that-is-long-enough-456")).toBeNull();
    expect(readTicketCode(code.replace("3f2b", "4f2b"), secret)).toBeNull();
    expect(readTicketCode("hello", secret)).toBeNull();
    expect(readTicketCode("", secret)).toBeNull();
  });
  it("needs a real booking id and a long secret", () => {
    expect(() => ticketCode("nope", secret)).toThrow();
    expect(() => readTicketSecret({})).toThrow(/TICKET_SIGNING_SECRET/);
    expect(readTicketSecret({ NEON_AUTH_COOKIE_SECRET: secret })).toBe(secret);
    expect(readTicketSecret({ TICKET_SIGNING_SECRET: `${secret}x`, NEON_AUTH_COOKIE_SECRET: secret })).toBe(`${secret}x`);
  });
});

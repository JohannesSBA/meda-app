import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isUuid } from "@/lib/uuid";

/**
 * Ticket codes (issue #31): the booking id and a signature, so a code can't be guessed or made
 * up from a booking id alone. Shown as a QR code to the guest and read by the host's check-in
 * screen. Signed with TICKET_SIGNING_SECRET, or NEON_AUTH_COOKIE_SECRET when that isn't set.
 */

type Env = Record<string, string | undefined>;

export function readTicketSecret(env: Env = process.env): string {
  const secret = env.TICKET_SIGNING_SECRET?.trim() || env.NEON_AUTH_COOKIE_SECRET?.trim();
  if (!secret || secret.length < 32) throw new Error("TICKET_SIGNING_SECRET (or NEON_AUTH_COOKIE_SECRET) must be at least 32 characters");
  return secret;
}

function signature(bookingId: string, secret: string): string {
  // 16 bytes of HMAC keeps the QR code small while staying far beyond guessing.
  return createHmac("sha256", secret).update(`ticket:${bookingId}`).digest("base64url").slice(0, 22);
}

/** "T1." + booking id without dashes + "." + signature. */
export function ticketCode(bookingId: string, secret: string = readTicketSecret()): string {
  if (!isUuid(bookingId)) throw new Error(`Expected a booking id, got ${bookingId}`);
  return `T1.${bookingId.replaceAll("-", "")}.${signature(bookingId, secret)}`;
}

/** The booking id a code stands for, or null when the code is malformed or its signature is wrong. */
export function readTicketCode(code: string, secret: string = readTicketSecret()): string | null {
  const match = /^T1\.([0-9a-f]{32})\.([A-Za-z0-9_-]{22})$/.exec(code.trim());
  if (!match) return null;
  const hex = match[1];
  const bookingId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  const expected = Buffer.from(signature(bookingId, secret));
  const given = Buffer.from(match[2]);
  return expected.length === given.length && timingSafeEqual(expected, given) ? bookingId : null;
}

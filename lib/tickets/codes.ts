import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { splitTicketCode } from "@/lib/tickets/rules";
import { isUuid } from "@/lib/uuid";

/**
 * Ticket codes (issue #31): the booking id and a signature, so a code can't be guessed or made
 * up from a booking id alone. Shown as a QR code to the guest and read by the host's check-in
 * screen. Signed with TICKET_SIGNING_SECRET, or BETTER_AUTH_SECRET when that isn't set.
 */

type Env = Record<string, string | undefined>;

export function readTicketSecret(env: Env = process.env): string {
  const secret = env.TICKET_SIGNING_SECRET?.trim() || env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) throw new Error("TICKET_SIGNING_SECRET (or BETTER_AUTH_SECRET) must be at least 32 characters");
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
  const parts = splitTicketCode(code);
  if (!parts) return null;
  const expected = Buffer.from(signature(parts.bookingId, secret));
  const given = Buffer.from(parts.signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? parts.bookingId : null;
}

/**
 * What a phone without internet recognizes the booking's ticket by (MED-91). A hash, so the guest
 * list a phone keeps can't be used to make tickets. `hashTicketCode` in lib/tickets/offline.ts
 * works out the same from a scanned code.
 */
export function ticketHash(bookingId: string): string {
  return createHash("sha256").update(ticketCode(bookingId)).digest("hex");
}

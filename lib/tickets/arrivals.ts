import type { CheckInRefusal } from "@/lib/tickets/rules";
import { isUuid } from "@/lib/uuid";

/**
 * What a check-in screen sends Meda, one or many at a time, to `/api/check-in/<event>` (MED-91).
 * Shared by the phone and the server, so it stays pure.
 */

/** A guest at the door. */
export type Arrival = {
  /** Made on the phone. Sending the same arrival twice records it once. */
  id: string;
  ticket: { code: string } | { bookingId: string };
  /** How long ago they came. Not a time, because a phone's clock can be wrong. */
  agoMs: number;
  /** True when the phone had no internet and staff already let them in; false when they wait for the answer. */
  admitted: boolean;
};

export type ArrivalAnswer = { id: string } & (
  | { ok: true; name: string | null; spots: number; alreadyAt: string | null }
  | { ok: false; reason: CheckInRefusal | "bad-code" }
);

/** The most arrivals in one request. A phone with more sends them in turns. */
export const MAX_ARRIVALS = 25;
/** Longer than any ticket code. */
const MAX_CODE_LENGTH = 200;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Phones let go of arrivals this long after the event, sent or not. */
export const KEEP_UNSENT_MS = 7 * DAY_MS;
/** So nothing a phone sends can be older than this. */
const MAX_AGO_MS = KEEP_UNSENT_MS + DAY_MS;

export function arrivedAt({ agoMs }: Pick<Arrival, "agoMs">, now: Date): Date {
  return new Date(now.getTime() - Math.min(Math.max(agoMs, 0), MAX_AGO_MS));
}

function parseTicket(input: unknown): Arrival["ticket"] | null {
  if (typeof input !== "object" || input === null) return null;
  const { code, bookingId } = input as Record<string, unknown>;
  if (typeof code === "string" && code.trim() && code.length <= MAX_CODE_LENGTH) return { code };
  return isUuid(bookingId) ? { bookingId } : null;
}

function parseArrival(input: unknown): Arrival | null {
  if (typeof input !== "object" || input === null) return null;
  const { id, ticket: sentTicket, agoMs, admitted } = input as Record<string, unknown>;
  const ticket = parseTicket(sentTicket);
  if (!ticket || !isUuid(id) || typeof agoMs !== "number" || !Number.isFinite(agoMs) || typeof admitted !== "boolean") return null;
  return { id, ticket, agoMs, admitted };
}

/** The arrivals in a request's body, or null when it isn't a list of them. An empty list is fine: a phone sends one to see if Meda can be reached. */
export function parseArrivals(input: unknown): Arrival[] | null {
  const sent = typeof input === "object" && input !== null ? (input as Record<string, unknown>).arrivals : null;
  if (!Array.isArray(sent) || sent.length > MAX_ARRIVALS) return null;
  const arrivals = sent.map(parseArrival);
  return arrivals.every((arrival) => arrival !== null) ? arrivals : null;
}

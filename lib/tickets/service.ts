import "server-only";
import QRCode from "qrcode";
import { getDb, type Database } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { loadEventActor, lockEventActor } from "@/lib/events/access";
import { eventEndsAt, runsEvent } from "@/lib/events/rules";
import { getEventDetails } from "@/lib/events/queries";
import { arrivedAt, type Arrival } from "@/lib/tickets/arrivals";
import { readTicketCode, ticketCode, ticketHash } from "@/lib/tickets/codes";
import {
  findForCheckIn,
  getTicket,
  listCheckInProblems,
  listGuests,
  markCheckedIn,
  saveCheckInProblem,
  type CheckInProblemRow,
  type Guest,
  type Ticket,
} from "@/lib/tickets/queries";
import { decideCheckIn, type CheckInRefusal } from "@/lib/tickets/rules";

/** The person's ticket with its code drawn as an SVG QR code (made on the server: no client JS). */
export const loadTicket = withErrorReporting(
  ({ userId, bookingId }: { userId: string; bookingId: string }) => ({ operation: "tickets.load", userId, details: { bookingId } }),
  async ({ userId, bookingId }: { userId: string; bookingId: string }): Promise<(Ticket & { code: string; qrSvg: string }) | null> => {
    const ticket = await getTicket(getDb(), { bookingId, userId });
    if (!ticket) return null;
    const code = ticketCode(ticket.bookingId);
    const qrSvg = await QRCode.toString(code, { type: "svg", errorCorrectionLevel: "M", margin: 2 });
    return { ...ticket, code, qrSvg };
  },
);

/** `hash` is what a phone without internet recognizes the guest's ticket by. */
type ListedGuest = Guest & { hash: string };

export type CheckInList = { eventTitle: string; endsAt: Date; guests: ListedGuest[]; problems: CheckInProblemRow[] };

/** The host's guest list for check-in, or null when the person doesn't run this event. */
export const loadCheckInList = withErrorReporting(
  ({ hostId, eventId }: { hostId: string; eventId: string; now: Date }) => ({ operation: "tickets.check_in_list", userId: hostId, details: { eventId } }),
  async ({ hostId, eventId, now }: { hostId: string; eventId: string; now: Date }): Promise<CheckInList | null> => {
    const db = getDb();
    const details = await getEventDetails(db, eventId, now);
    if (!details || !runsEvent(details.event, await loadEventActor(db, hostId), "takeBookings")) return null;
    const [guests, problems] = await Promise.all([listGuests(db, eventId), listCheckInProblems(db, eventId)]);
    return {
      eventTitle: details.event.title,
      endsAt: eventEndsAt(details.event),
      guests: guests.map((guest) => ({ ...guest, hash: ticketHash(guest.bookingId) })),
      problems,
    };
  },
);

export type CheckInResult =
  | { ok: true; name: string | null; spots: number; alreadyAt: Date | null }
  | { ok: false; reason: CheckInRefusal | "not-host" | "bad-code" };

type CheckIn = { hostId: string; eventId: string; arrival: Arrival; now: Date };

/**
 * Records one arrival, from a scanned (or typed) ticket code or from the list. Only people who
 * run the event can (its host, or whoever takes bookings in its partner); the booking must be
 * confirmed and for this event. The same arrival sent again gets the same answer. When the guest
 * was already let in without internet, whatever is wrong is noted for the host instead.
 */
export const checkInGuest = withErrorReporting(
  ({ hostId, eventId }: CheckIn) => ({ operation: "tickets.check_in", userId: hostId, details: { eventId } }),
  async ({ hostId, eventId, arrival, now }: CheckIn): Promise<CheckInResult> => {
    return getDb().transaction(async (tx): Promise<CheckInResult> => {
      // Held until the arrival is saved, so staff can't be removed halfway through a check-in.
      const actor = await lockEventActor(tx, hostId);
      const details = await getEventDetails(tx, eventId, now);
      if (!details || !runsEvent(details.event, actor, "takeBookings")) return { ok: false, reason: "not-host" };

      const at = arrivedAt(arrival, now);
      const bookingId = "code" in arrival.ticket ? readTicketCode(arrival.ticket.code) : arrival.ticket.bookingId;
      const result = bookingId ? await admit(tx, { bookingId, eventId, arrivalId: arrival.id, at, now }) : ({ ok: false, reason: "bad-code" } as const);
      const problem = !result.ok ? result.reason : result.alreadyAt ? "already-in" : null;
      if (problem && arrival.admitted) {
        // Another event's guest is none of this host's business, so that booking isn't linked.
        const isTheirs = problem === "already-in" || problem === "not-confirmed";
        await saveCheckInProblem(tx, { id: arrival.id, eventId, bookingId: isTheirs ? bookingId : null, reason: problem, arrivedAt: at });
      }
      return result;
    });
  },
);

type AdmitResult = { ok: true; name: string | null; spots: number; alreadyAt: Date | null } | { ok: false; reason: CheckInRefusal };

/** Marks the booking's guest as arrived, or says why not or since when they are in. */
async function admit(tx: Database, { bookingId, eventId, arrivalId, at, now }: { bookingId: string; eventId: string; arrivalId: string; at: Date; now: Date }): Promise<AdmitResult> {
  const read = async (): Promise<AdmitResult> => {
    const booking = await findForCheckIn(tx, bookingId);
    const decision = decideCheckIn(booking, eventId);
    if (!decision.ok) return decision;
    if (!booking) return { ok: false, reason: "not-found" };
    // Sent before, but the phone never heard back.
    const isThisArrival = booking.checkInId === arrivalId;
    return { ok: true, name: booking.name, spots: booking.spots, alreadyAt: isThisArrival ? null : decision.alreadyAt };
  };
  const before = await read();
  if (!before.ok || before.alreadyAt) return before;
  await markCheckedIn(tx, { bookingId, arrivalId, at, now });
  // Read again: between our read and our write another scan may have admitted them, or the guest cancelled.
  return read();
}

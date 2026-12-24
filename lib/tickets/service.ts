import "server-only";
import QRCode from "qrcode";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { loadEventActor, lockEventActor } from "@/lib/events/access";
import { runsEvent } from "@/lib/events/rules";
import { getEventDetails } from "@/lib/events/queries";
import { readTicketCode, ticketCode } from "@/lib/tickets/codes";
import { findForCheckIn, getTicket, listGuests, markCheckedIn, type Guest, type Ticket } from "@/lib/tickets/queries";
import { checkInCounts, decideCheckIn, type CheckInRefusal } from "@/lib/tickets/rules";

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

export type CheckInList = { eventTitle: string; startsAt: Date; guests: Guest[]; booked: number; arrived: number };

/** The host's guest list for check-in, or null when the person doesn't run this event. */
export const loadCheckInList = withErrorReporting(
  ({ hostId, eventId }: { hostId: string; eventId: string; now: Date }) => ({ operation: "tickets.check_in_list", userId: hostId, details: { eventId } }),
  async ({ hostId, eventId, now }: { hostId: string; eventId: string; now: Date }): Promise<CheckInList | null> => {
    const db = getDb();
    const details = await getEventDetails(db, eventId, now);
    if (!details || !runsEvent(details.event, await loadEventActor(db, hostId), "takeBookings")) return null;
    const guests = await listGuests(db, eventId);
    return { eventTitle: details.event.title, startsAt: details.event.startsAt, guests, ...checkInCounts(guests) };
  },
);

export type CheckInResult =
  | { ok: true; name: string | null; spots: number; alreadyAt: Date | null }
  | { ok: false; reason: CheckInRefusal | "not-host" | "bad-code" };

/**
 * Checks a guest in, from a scanned (or typed) ticket code or from the list. Only people who
 * run the event can (its host, or whoever takes bookings in its partner); the booking must be confirmed and for this event.
 */
export const checkInGuest = withErrorReporting(
  ({ hostId, eventId }: { hostId: string; eventId: string; ticket: { code: string } | { bookingId: string }; now: Date }) => ({
    operation: "tickets.check_in",
    userId: hostId,
    details: { eventId },
  }),
  async ({
    hostId,
    eventId,
    ticket,
    now,
  }: {
    hostId: string;
    eventId: string;
    ticket: { code: string } | { bookingId: string };
    now: Date;
  }): Promise<CheckInResult> => {
    return getDb().transaction(async (tx): Promise<CheckInResult> => {
      // Held until the arrival is saved, so staff can't be removed halfway through a check-in.
      const actor = await lockEventActor(tx, hostId);
      const details = await getEventDetails(tx, eventId, now);
      if (!details || !runsEvent(details.event, actor, "takeBookings")) return { ok: false, reason: "not-host" };
      const bookingId = "code" in ticket ? readTicketCode(ticket.code) : ticket.bookingId;
      if (!bookingId) return { ok: false, reason: "bad-code" };

      const booking = await findForCheckIn(tx, bookingId);
      const decision = decideCheckIn(booking, eventId);
      if (!decision.ok || !booking) return decision.ok ? { ok: false, reason: "not-found" } : decision;
      if (decision.alreadyAt) return { ok: true, name: booking.name, spots: booking.spots, alreadyAt: decision.alreadyAt };
      if (await markCheckedIn(tx, { bookingId, now })) return { ok: true, name: booking.name, spots: booking.spots, alreadyAt: null };
      // The booking changed between our read and our write: another scan admitted it, or the guest
      // cancelled. Decide again from what is there now.
      const current = await findForCheckIn(tx, bookingId);
      const again = decideCheckIn(current, eventId);
      if (!again.ok || !current) return again.ok ? { ok: false, reason: "not-found" } : again;
      return { ok: true, name: current.name, spots: current.spots, alreadyAt: again.alreadyAt ?? now };
    });
  },
);

"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { handBookingValues, parseHandBooking, parseSpots, type HandBookingErrors, type HandBookingValues } from "@/lib/bookings/hand-form";
import { bookByHand, cancelByHand, changeByHand, markPaid, undoPaid } from "@/lib/bookings/service";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { withErrorReporting } from "@/lib/errors";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { parseEventNote, EVENT_NOTE_MAX } from "@/lib/organizations/event-note-rules";
import { changeEventNote } from "@/lib/organizations/workspace";
import { PARTNER_EVENTS_COPY } from "@/lib/partner-events-copy";
import { parseDirectPayment } from "@/lib/payments/direct-rules";

/** What the form that adds a booking shows after a submit: what was typed stays when it was refused. */
export type AddBookingState = { notice: string } | { error: string; errors: HandBookingErrors; values: HandBookingValues } | null;
/** `field` names the input an error is about: it shows beside that field, not in a toast. */
export type ChangeBookingState = { notice: string } | { error: string; field?: string } | null;
/** A refused note keeps what was typed. `current` is what a colleague saved meanwhile, null when they removed the note. */
export type NoteState = { notice: string } | { error: string; body: string; seen: string; current?: string | null; field?: "body" } | null;

/** The signed-in person's id. Whether they run the event is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

type Refused = Extract<Awaited<ReturnType<typeof bookByHand | typeof changeByHand | typeof cancelByHand>>, { ok: false }>;

function refusalMessage(refused: Refused, copy: (typeof HAND_BOOKING_COPY)["en"]): string {
  return refused.reason === "not-enough-spots" ? copy.notEnough(refused.spotsLeft ?? 0) : copy.refusals[refused.reason];
}

export const addBookingAction = withErrorReporting(
  (...[eventId]: [string, AddBookingState, FormData]) => ({ operation: "bookings.add_by_hand_action", details: { eventId } }),
  async (eventId: string, _previous: AddBookingState, formData: FormData): Promise<AddBookingState> => {
    const actorId = await requireUserId();
    const values = handBookingValues(formData);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked, errors: {}, values };
    const copy = HAND_BOOKING_COPY[await getLocale()];
    const parsed = parseHandBooking(formData);
    if (!parsed.ok) return { error: copy.checkFields, errors: parsed.errors, values };
    const limited = await refusedByLimit("bookByHand", { account: actorId });
    if (limited) return { error: limited, errors: {}, values };
    const result = await bookByHand({ eventId, actorId, contact: parsed.contact, spots: parsed.spots, now: new Date() });
    if (!result.ok) return { error: refusalMessage(result, copy), errors: {}, values };
    refresh();
    return { notice: copy.added(result.name, parsed.spots) };
  },
);

export const changeSpotsAction = withErrorReporting(
  (...[eventId, bookingId]: [string, string, ChangeBookingState, FormData]) => ({ operation: "bookings.change_by_hand_action", details: { eventId, bookingId } }),
  async (eventId: string, bookingId: string, _previous: ChangeBookingState, formData: FormData): Promise<ChangeBookingState> => {
    const actorId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = HAND_BOOKING_COPY[await getLocale()];
    const spots = parseSpots(formData.get("spots"));
    if (spots === null) return { error: copy.fieldErrors.spots, field: "spots" };
    const result = await changeByHand({ eventId, bookingId, actorId, spots, now: new Date() });
    if (!result.ok) return { error: refusalMessage(result, copy) };
    refresh();
    return { notice: copy.saved };
  },
);

export const cancelBookingAction = withErrorReporting(
  (...[eventId, bookingId]: [string, string]) => ({ operation: "bookings.cancel_by_hand_action", details: { eventId, bookingId } }),
  async (eventId: string, bookingId: string): Promise<ChangeBookingState> => {
    const actorId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const result = await cancelByHand({ eventId, bookingId, actorId, now: new Date() });
    if (!result.ok) return { error: refusalMessage(result, HAND_BOOKING_COPY[await getLocale()]) };
    // The row now reads "Cancelled" and loses these buttons, which says it better than a notice.
    refresh();
    return null;
  },
);

/** Records that a guest paid the partner directly (MED-35). The row then says so, so there is no notice. */
export const markPaidAction = withErrorReporting(
  (...[eventId, bookingId]: [string, string, ChangeBookingState, FormData]) => ({ operation: "payments.mark_paid_directly_action", details: { eventId, bookingId } }),
  async (eventId: string, bookingId: string, _previous: ChangeBookingState, formData: FormData): Promise<ChangeBookingState> => {
    const actorId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = DIRECT_PAYMENT_COPY[await getLocale()];
    const payment = parseDirectPayment(formData);
    if (!payment) return { error: copy.invalid, field: "amountEtb" };
    const result = await markPaid({ eventId, bookingId, actorId, payment, now: new Date() });
    if (!result.ok) return { error: copy.refusals[result.reason] };
    refresh();
    return null;
  },
);

export const undoPaidAction = withErrorReporting(
  (...[eventId, paymentId]: [string, string]) => ({ operation: "payments.undo_paid_directly_action", details: { eventId, paymentId } }),
  async (eventId: string, paymentId: string): Promise<ChangeBookingState> => {
    const actorId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const result = await undoPaid({ eventId, paymentId, actorId, now: new Date() });
    if (!result.ok) return { error: DIRECT_PAYMENT_COPY[await getLocale()].refusals[result.reason] };
    refresh();
    return null;
  },
);

/** Saves the team's note about the event (MED-57). `seen` is when the note they started from was saved. */
export const saveNoteAction = withErrorReporting(
  (...[eventId]: [string, NoteState, FormData]) => ({ operation: "organizations.save_note_action", details: { eventId } }),
  async (eventId: string, _previous: NoteState, formData: FormData): Promise<NoteState> => {
    const actorId = await requireUserId();
    const typed = { body: String(formData.get("body") ?? ""), seen: String(formData.get("seen") ?? "") };
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked, ...typed };
    const copy = PARTNER_EVENTS_COPY[await getLocale()].note;
    const body = parseEventNote(formData.get("body"));
    if (body === null) return { error: copy.tooLong(EVENT_NOTE_MAX), ...typed, field: "body" };
    const result = await changeEventNote({ eventId, actorId, body, seen: typed.seen ? new Date(typed.seen) : null, now: new Date() });
    if (!result.ok && result.reason === "changed") {
      return { error: copy.refusals.changed, body: typed.body, seen: result.current?.updatedAt.toISOString() ?? "", current: result.current?.body ?? null };
    }
    if (!result.ok) return { error: copy.refusals[result.reason], ...typed };
    refresh();
    return { notice: copy.saved };
  },
);

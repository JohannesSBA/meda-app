import type { BookingRefusal, CancelRefusal } from "@/lib/bookings/rules";
import { formatEtb } from "@/lib/format";

/** Words for booking on an event's page, in one place so they can be translated later. */
export const BOOKING_COPY = {
  spotsLabel: "Spots",
  decrease: "One spot fewer",
  increase: "One spot more",
  total: "Total",
  book: "Book",
  booking: "Booking…",
  bookFree: (spots: number) => (spots === 1 ? "Book 1 spot" : `Book ${spots} spots`),
  note: (priceSantim: number) =>
    priceSantim === 0
      ? "Free. You can cancel any time before it starts."
      : "You'll pay with Chapa next. Your spots are held for 15 minutes while you pay.",
  booked: (spots: number) => (spots === 1 ? "You've booked 1 spot." : `You've booked ${spots} spots.`),
  bookedNote: "We've emailed you the details. Cancel before it starts if you can't make it.",
  pending: (spots: number) => (spots === 1 ? "1 spot held for you." : `${spots} spots held for you.`),
  pendingNote: (until: string | null) => (until ? `Waiting for payment. The hold ends at ${until}.` : "Waiting for payment."),
  pay: (santim: number) => `Pay ${formatEtb(santim)} with Chapa`,
  paying: "Opening Chapa…",
  paymentsOff: "Online payment isn't switched on yet. Your spots stay held until the hold ends.",
  cancel: "Cancel booking",
  cancelling: "Cancelling…",
  cancelled: "Your booking is cancelled and the spots are free again.",
  refusals: {
    "not-found": "This event no longer exists.",
    cancelled: "This event was cancelled.",
    "members-only": "Only members of this group can book this event.",
    started: "This event has already started.",
    host: "You're hosting this event, so you can't book it.",
    "already-booked": "You've already booked this event.",
    "invalid-spots": "Choose between 1 and 6 spots.",
    "not-enough-spots": "Someone took those spots first.",
    "no-booking": "You don't have a booking to cancel.",
    "checked-in": "You've been checked in, so this booking can't be cancelled.",
    "no-held-booking": "Your hold has ended. Book again to pay.",
  } satisfies Record<BookingRefusal | CancelRefusal | "no-held-booking", string>,
  spotsLeftNow: (left: number) => (left === 0 ? "The event is now full." : `Only ${left} left now.`),
  failed: "That didn't work. Try again in a moment.",
  totalFor: (santim: number) => (santim === 0 ? "Free" : formatEtb(santim)),
} as const;

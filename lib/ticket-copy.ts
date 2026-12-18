import type { CheckInRefusal } from "@/lib/tickets/rules";

/** Words for tickets and check-in, in one place so they can be translated later. */
export const TICKET_COPY = {
  metaTitle: (title: string) => `Ticket: ${title} · Meda`,
  loading: "Loading your ticket",
  title: "Your ticket",
  spots: (spots: number) => (spots === 1 ? "1 spot" : `${spots} spots`),
  show: "Show this at the event. The host scans it to check you in.",
  codeLabel: "Ticket code",
  qrLabel: (title: string) => `QR code for your ticket to ${title}`,
  checkedIn: (time: string) => `Checked in at ${time}.`,
  toEvent: "Open the event",
  notFound: { title: "We couldn't find that ticket", body: "It may be someone else's, or the booking isn't confirmed yet.", yourEvents: "See your events" },
  showTicket: "Show ticket",
  error: { title: "We couldn't load your ticket", body: "Your booking is safe. Try again in a moment.", retry: "Try again", yourEvents: "See your events" },
} as const;

export const CHECK_IN_COPY = {
  metaTitle: (title: string) => `Check-in: ${title} · Meda`,
  title: "Check people in",
  loading: "Loading the guest list",
  counter: (arrived: number, booked: number) => `${arrived} of ${booked} spots checked in`,
  scan: "Scan a ticket",
  stopScan: "Stop scanning",
  scanning: "Point the camera at the ticket's QR code.",
  noCamera: "This browser can't scan codes. Type the code under the QR code instead, or find the person below.",
  cameraBlocked: "Meda can't use the camera. Allow it in your browser settings, or type the code instead.",
  codeLabel: "Ticket code",
  codeHint: "Printed under the guest's QR code.",
  checkCode: "Check in",
  search: "Find a guest",
  searchHint: "Search by name",
  checkIn: "Check in",
  checkedIn: "Checked in",
  noGuests: "No confirmed guests yet.",
  noMatch: "Nobody by that name.",
  unknownName: "Guest without a name",
  welcome: (name: string | null, spots: number) => `${name ?? "Guest"} is in · ${TICKET_COPY.spots(spots)}`,
  already: (name: string | null, time: string) => `${name ?? "This ticket"} was already checked in at ${time}.`,
  refusals: {
    "not-found": "No booking matches that ticket.",
    "other-event": "That ticket is for a different event.",
    "not-confirmed": "That booking isn't confirmed (not paid, or cancelled).",
    "not-host": "Only the host can check people in.",
    "bad-code": "That isn't a valid Meda ticket code.",
  } satisfies Record<CheckInRefusal | "not-host" | "bad-code", string>,
  back: "Back to the event",
} as const;

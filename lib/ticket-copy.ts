import type { CheckInRefusal } from "@/lib/tickets/rules";
import { defineCopies } from "@/lib/i18n/copy";

/** Words for tickets and check-in, in one place so they can be translated later. */
const ticket_copy_en = {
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

const check_in_copy_en = {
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
  welcome: (name: string | null, spots: number) => `${name ?? "Guest"} is in · ${ticket_copy_en.spots(spots)}`,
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

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const TICKET_COPY = defineCopies(ticket_copy_en, {
  metaTitle: (title: string) => `ትኬት፦ ${title} · Meda`,
  loading: "ትኬትዎ እየተጫነ ነው",
  title: "ትኬትዎ",
  spots: (spots: number) => (spots === 1 ? "1 ቦታ" : `${spots} ቦታዎች`),
  show: "ይህን በዝግጅቱ ላይ ያሳዩ። አዘጋጁ ስካን አድርጎ ያስገባዎታል።",
  codeLabel: "የትኬት ኮድ",
  qrLabel: (title: string) => `ለ${title} የትኬትዎ QR ኮድ`,
  checkedIn: (time: string) => `${time} ላይ ገብተዋል።`,
  toEvent: "ዝግጅቱን ክፈት",
  notFound: { title: "ያንን ትኬት ማግኘት አልቻልንም", body: "የሌላ ሰው ሊሆን ይችላል፤ ወይም ቦታ ማስያዣው ገና አልተረጋገጠም።", yourEvents: "ዝግጅቶችዎን ይመልከቱ" },
  showTicket: "ትኬቱን አሳይ",
  error: { title: "ትኬትዎን መጫን አልቻልንም", body: "ቦታ ማስያዣዎ ደህና ነው። ትንሽ ቆይተው እንደገና ይሞክሩ።", retry: "እንደገና ይሞክሩ", yourEvents: "ዝግጅቶችዎን ይመልከቱ" },
});

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const CHECK_IN_COPY = defineCopies(check_in_copy_en, {
  metaTitle: (title: string) => `መግቢያ፦ ${title} · Meda`,
  title: "ተሳታፊዎችን ያስገቡ",
  loading: "የተሳታፊዎች ዝርዝር እየተጫነ ነው",
  counter: (arrived: number, booked: number) => `ከ${booked} ቦታዎች ${arrived} ገብተዋል`,
  scan: "ትኬት ስካን አድርግ",
  stopScan: "ስካን ማድረግ አቁም",
  scanning: "ካሜራውን ወደ ትኬቱ QR ኮድ ያቅኑ።",
  noCamera: "ይህ አሳሽ ኮዶችን ስካን ማድረግ አይችልም። በምትኩ ከQR ኮዱ ስር ያለውን ኮድ ይጻፉ፤ ወይም ሰውየውን ከታች ይፈልጉ።",
  cameraBlocked: "Meda ካሜራውን መጠቀም አይችልም። በአሳሽዎ ቅንብሮች ውስጥ ይፍቀዱ፤ ወይም በምትኩ ኮዱን ይጻፉ።",
  codeLabel: "የትኬት ኮድ",
  codeHint: "ከተሳታፊው QR ኮድ ስር የተጻፈው።",
  checkCode: "አስገባ",
  search: "ተሳታፊ ይፈልጉ",
  searchHint: "በስም ይፈልጉ",
  checkIn: "አስገባ",
  checkedIn: "ገብቷል",
  noGuests: "እስካሁን የተረጋገጠ ተሳታፊ የለም።",
  noMatch: "በዚያ ስም ማንም የለም።",
  unknownName: "ስም የሌለው ተሳታፊ",
  welcome: (name: string | null, spots: number) => `${name ?? "ተሳታፊው"} ገብቷል · ${spots === 1 ? "1 ቦታ" : `${spots} ቦታዎች`}`,
  already: (name: string | null, time: string) => `${name ?? "ይህ ትኬት"} አስቀድሞ ${time} ላይ ገብቷል።`,
  refusals: {
    "not-found": "ከዚያ ትኬት ጋር የሚዛመድ ቦታ ማስያዣ የለም።",
    "other-event": "ያ ትኬት የሌላ ዝግጅት ነው።",
    "not-confirmed": "ያ ቦታ ማስያዣ አልተረጋገጠም (አልተከፈለም ወይም ተሰርዟል)።",
    "not-host": "ተሳታፊዎችን ማስገባት የሚችለው አዘጋጁ ብቻ ነው።",
    "bad-code": "ያ ትክክለኛ የMeda ትኬት ኮድ አይደለም።",
  },
  back: "ወደ ዝግጅቱ ይመለሱ",
});

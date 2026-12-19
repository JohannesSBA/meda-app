import type { BookingRefusal, CancelRefusal } from "@/lib/bookings/rules";
import { formatEtb } from "@/lib/format";
import { defineCopies } from "@/lib/i18n/copy";

/** Words for booking on an event's page, in one place so they can be translated later. */
const booking_copy_en = {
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
  hostBannedNote: "This event's host was removed from Meda, so it can't take payments. You can cancel your hold.",
  holdLeft: (time: string) => `${time} left to pay`,
  holdEnded: "Your hold has ended. Updating…",
  pay: (santim: number) => `Pay ${formatEtb(santim)} with Chapa`,
  paying: "Opening Chapa…",
  paymentsOff: "Online payment isn't switched on yet. Your spots stay held until the hold ends.",
  checkedIn: "You're checked in.",
  checkedInAt: (time: string) => `Checked in at ${time}.`,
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
    "host-banned": "This event's host was removed from Meda, so it can't take payments. You can cancel your hold.",
  } satisfies Record<BookingRefusal | CancelRefusal | "no-held-booking" | "host-banned", string>,
  spotsLeftNow: (left: number) => (left === 0 ? "The event is now full." : `Only ${left} left now.`),
  failed: "That didn't work. Try again in a moment.",
  totalFor: (santim: number) => (santim === 0 ? "Free" : formatEtb(santim)),
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const BOOKING_COPY = defineCopies(booking_copy_en, {
  spotsLabel: "ቦታዎች",
  decrease: "አንድ ቦታ ቀንስ",
  increase: "አንድ ቦታ ጨምር",
  total: "ጠቅላላ",
  book: "ቦታ ያዝ",
  booking: "በመያዝ ላይ…",
  bookFree: (spots: number) => (spots === 1 ? "1 ቦታ ያዝ" : `${spots} ቦታዎች ያዝ`),
  note: (priceSantim: number) =>
    priceSantim === 0
      ? "ነጻ ነው። ከመጀመሩ በፊት በማንኛውም ጊዜ መሰረዝ ይችላሉ።"
      : "ቀጥሎ በቻፓ ይከፍላሉ። በሚከፍሉበት ጊዜ ቦታዎችዎ ለ15 ደቂቃ ይያዙልዎታል።",
  booked: (spots: number) => (spots === 1 ? "1 ቦታ ይዘዋል።" : `${spots} ቦታዎች ይዘዋል።`),
  bookedNote: "ዝርዝሩን በኢሜይል ልከንልዎታል። መምጣት ካልቻሉ ከመጀመሩ በፊት ይሰርዙ።",
  pending: (spots: number) => (spots === 1 ? "1 ቦታ ተይዞልዎታል።" : `${spots} ቦታዎች ተይዘውልዎታል።`),
  pendingNote: (until: string | null) => (until ? `ክፍያ በመጠባበቅ ላይ። ቦታው እስከ ${until} ድረስ ይቆያል።` : "ክፍያ በመጠባበቅ ላይ።"),
  hostBannedNote: "የዚህ ዝግጅት አዘጋጅ ከMeda ተወግዷል፤ ስለዚህ ክፍያ መቀበል አይችልም። ቦታ መያዣዎን መሰረዝ ይችላሉ።",
  holdLeft: (time: string) => `ለመክፈል ${time} ቀርቷል`,
  holdEnded: "የመያዣ ጊዜዎ አልቋል። በማዘመን ላይ…",
  pay: (santim: number) => `${formatEtb(santim, "am")} በቻፓ ይክፈሉ`,
  paying: "ቻፓን በመክፈት ላይ…",
  paymentsOff: "የኦንላይን ክፍያ ገና አልተከፈተም። ቦታዎችዎ የመያዣ ጊዜው እስኪያልቅ ድረስ ይቆያሉ።",
  checkedIn: "ገብተው ተመዝግበዋል።",
  checkedInAt: (time: string) => `${time} ላይ ገብተው ተመዝግበዋል።`,
  cancel: "ቦታ ማስያዣውን ሰርዝ",
  cancelling: "በመሰረዝ ላይ…",
  cancelled: "ቦታ ማስያዣዎ ተሰርዟል፤ ቦታዎቹም ተለቀዋል።",
  refusals: {
    "not-found": "ይህ ዝግጅት ከእንግዲህ የለም።",
    cancelled: "ይህ ዝግጅት ተሰርዟል።",
    "members-only": "ይህን ዝግጅት መያዝ የሚችሉት የዚህ ቡድን አባላት ብቻ ናቸው።",
    started: "ይህ ዝግጅት አስቀድሞ ጀምሯል።",
    host: "ይህን ዝግጅት እርስዎ ያዘጋጁታል፤ ስለዚህ ቦታ መያዝ አይችሉም።",
    "already-booked": "በዚህ ዝግጅት አስቀድመው ቦታ ይዘዋል።",
    "invalid-spots": "ከ1 እስከ 6 ቦታዎች ይምረጡ።",
    "not-enough-spots": "እነዚያን ቦታዎች ሌላ ሰው ቀድሞ ወስዷቸዋል።",
    "no-booking": "የሚሰረዝ ቦታ ማስያዣ የለዎትም።",
    "checked-in": "ገብተው ተመዝግበዋል፤ ስለዚህ ይህ ቦታ ማስያዣ ሊሰረዝ አይችልም።",
    "no-held-booking": "የመያዣ ጊዜዎ አልቋል። ለመክፈል እንደገና ቦታ ይያዙ።",
    "host-banned": "የዚህ ዝግጅት አዘጋጅ ከMeda ተወግዷል፤ ስለዚህ ክፍያ መቀበል አይችልም። ቦታ መያዣዎን መሰረዝ ይችላሉ።",
  },
  spotsLeftNow: (left: number) => (left === 0 ? "ዝግጅቱ አሁን ሞልቷል።" : `አሁን የቀሩት ${left} ብቻ ናቸው።`),
  failed: "አልሰራም። ትንሽ ቆይተው እንደገና ይሞክሩ።",
  totalFor: (santim: number) => (santim === 0 ? "ነጻ" : formatEtb(santim, "am")),
});

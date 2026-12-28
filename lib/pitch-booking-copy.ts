import type { ChangeRentalResult, BookRentalResult, CancelRentalResult } from "@/lib/bookings/rentals";
import { RENTAL_LIMITS, type RentalErrors } from "@/lib/bookings/rental-form";
import { defineCopies } from "@/lib/i18n/copy";
import type { Locale } from "@/lib/i18n/locales";
import type { Slot } from "@/lib/organizations/space-rules";

type Reason<Result> = Extract<Result, { ok: false }> extends infer Refused ? (Refused extends { reason: infer Name } ? Name : never) : never;
type Refusal = Exclude<Reason<BookRentalResult> | Reason<ChangeRentalResult> | Reason<CancelRentalResult>, "space-taken" | "below-paid">;
type Problem = Exclude<NonNullable<RentalErrors["price"]>, true>;

/** Words for booking a whole pitch for one guest, and for the day view it starts from (MED-61). */
const en = {
  /** What it is called where its guest isn't named. */
  name: "Pitch booking",
  unknownGuest: "Guest without a name",
  book: "Book a pitch",
  day: {
    openUntil: (from: string, to: string) => `Open ${from} to ${to}`,
    closed: "Closed all day",
    closedFor: (reason: string) => `Closed: ${reason}`,
    free: "Free",
    freeHours: "Free hours",
    bookAt: (pitch: string, time: string) => `Book ${pitch} at ${time}`,
    nothingFree: "No free hours left.",
    paid: "Paid",
    noCharge: "No charge",
    toPay: (amount: string) => `${amount} to pay`,
    elsewhere: "Not on a pitch",
    noPitches: { owner: "Add your pitches in Settings to see their free hours here.", staff: "Ask the owner to add your pitches in Settings to see their free hours here." },
  },
  form: {
    title: "Book a pitch",
    intro: "For someone who called or walked in and wants the whole pitch.",
    pitch: "Pitch",
    choosePitch: "Choose a pitch",
    date: "Date",
    time: "Starts at",
    minutes: "How long",
    price: "Price for the whole booking (ETB)",
    priceHint: (rate: string) => `${rate} an hour. Change it if you agreed on something else.`,
    noRate: "Enter 0 if it's free.",
    method: "Paid already?",
    notPaid: "Not yet",
    paid: "Amount paid (ETB)",
    paidHint: "Enter less than the price for a deposit.",
    submit: "Book pitch",
    pending: "Booking…",
  },
  screen: {
    back: "Calendar",
    guest: "Guest",
    seeGuest: "See everything they booked",
    payment: "Payment",
    price: (amount: string) => `Price ${amount}`,
    changeTitle: "Change the time or price",
    save: "Save changes",
    saving: "Saving…",
    saved: "Saved.",
    cancelTitle: "Cancel this booking",
    cancelBody: "The pitch is free again. This can't be undone.",
    cancelConfirm: "Yes, cancel this booking",
    confirmFirst: "Tick the box to confirm.",
    cancel: "Cancel booking",
    cancelling: "Cancelling…",
    cancelled: "This booking is cancelled.",
  },
  setup: {
    noPitches: "Add a pitch in Settings first.",
    noPlace: "Set where your venue is in Settings first.",
    askOwner: "Ask the owner to do this.",
    open: "Open Settings",
  },
  checkFields: "Check the marked fields.",
  errors: {
    spaceId: "Choose a pitch.",
    date: { required: "Pick a date.", "too-far-back": `Pick a date in the last ${RENTAL_LIMITS.daysBack} days.`, "too-far-ahead": "Pick a date within a year from now." },
    time: "Pick a start time.",
    minutes: "Choose how long.",
    price: { required: "Enter the price, or 0 if it's free.", invalid: "Enter a price such as 1500 or 1500.50, up to 100,000." },
    paid: { invalid: "Enter an amount above 0, such as 500.", "too-much": "That's more than the price.", "nothing-to-pay": "There's nothing to pay at this price." },
  },
  belowPaid: (amount: string) => `They already paid ${amount}. Undo that payment first, or keep the price at least that high.`,
  refusals: {
    "not-partner": "You're no longer part of this account.",
    "not-allowed": "Your role doesn't include this. Ask the owner.",
    "not-yours": "This booking isn't yours to change.",
    paused: "Meda has paused this account, so you can't add bookings.",
    "no-owner": "This account has no owner right now. Ask Meda to invite one first.",
    "no-place": "Set where your venue is in Settings first.",
    cancelled: "This booking is already cancelled.",
  } satisfies Record<Refusal, string>,
};

/** The Amharic is a draft for a native speaker to check. */
export const PITCH_BOOKING_COPY = defineCopies(en, {
  name: "የሜዳ ኪራይ",
  unknownGuest: "ስም የሌለው እንግዳ",
  book: "ሜዳ ያስይዙ",
  day: {
    openUntil: (from, to) => `ከ${from} እስከ ${to} ክፍት ነው`,
    closed: "ቀኑን ሙሉ ዝግ ነው",
    closedFor: (reason) => `ዝግ፦ ${reason}`,
    free: "ክፍት",
    freeHours: "ክፍት ሰዓቶች",
    bookAt: (pitch, time) => `${pitch}ን በ${time} ያስይዙ`,
    nothingFree: "የቀረ ክፍት ሰዓት የለም።",
    paid: "ተከፍሏል",
    noCharge: "ክፍያ የለውም",
    toPay: (amount) => `${amount} ይቀራል`,
    elsewhere: "ሜዳ ያልተመደበላቸው",
    noPitches: { owner: "ክፍት ሰዓቶችን እዚህ ለማየት ሜዳዎችዎን በቅንብሮች ውስጥ ይጨምሩ።", staff: "ክፍት ሰዓቶችን እዚህ ለማየት ባለቤቱ ሜዳዎችን በቅንብሮች ውስጥ እንዲጨምሩ ይጠይቁ።" },
  },
  form: {
    title: "ሜዳ ያስይዙ",
    intro: "ደውለው ወይም በአካል መጥተው ሙሉ ሜዳውን ለሚፈልጉ።",
    pitch: "ሜዳ",
    choosePitch: "ሜዳ ይምረጡ",
    date: "ቀን",
    time: "የሚጀምርበት ሰዓት",
    minutes: "ርዝመት",
    price: "የጠቅላላው ዋጋ (ብር)",
    priceHint: (rate) => `በሰዓት ${rate}። በሌላ ዋጋ ከተስማሙ ይቀይሩት።`,
    noRate: "ነፃ ከሆነ 0 ያስገቡ።",
    method: "አስቀድመው ከፍለዋል?",
    notPaid: "ገና",
    paid: "የተከፈለው መጠን (ብር)",
    paidHint: "ቀብድ ከሆነ ከዋጋው ያነሰ መጠን ያስገቡ።",
    submit: "ሜዳውን ያስይዙ",
    pending: "በማስያዝ ላይ…",
  },
  screen: {
    back: "የቀን መቁጠሪያ",
    guest: "እንግዳ",
    seeGuest: "ያስያዙትን ሁሉ ይመልከቱ",
    payment: "ክፍያ",
    price: (amount) => `ዋጋ ${amount}`,
    changeTitle: "ሰዓቱን ወይም ዋጋውን ይቀይሩ",
    save: "ለውጦቹን አስቀምጥ",
    saving: "በማስቀመጥ ላይ…",
    saved: "ተቀምጧል።",
    cancelTitle: "ይህን ኪራይ ይሰርዙ",
    cancelBody: "ሜዳው እንደገና ክፍት ይሆናል። ይህ ሊመለስ አይችልም።",
    cancelConfirm: "አዎ፣ ይህን ኪራይ ሰርዝ",
    confirmFirst: "ለማረጋገጥ ሳጥኑ ላይ ምልክት ያድርጉ።",
    cancel: "ኪራዩን ሰርዝ",
    cancelling: "በመሰረዝ ላይ…",
    cancelled: "ይህ ኪራይ ተሰርዟል።",
  },
  setup: {
    noPitches: "መጀመሪያ በቅንብሮች ውስጥ ሜዳ ይጨምሩ።",
    noPlace: "መጀመሪያ በቅንብሮች ውስጥ ቦታዎ የት እንደሆነ ያስገቡ።",
    askOwner: "ባለቤቱ ይህን እንዲያደርጉ ይጠይቁ።",
    open: "ቅንብሮችን ክፈት",
  },
  checkFields: "ምልክት የተደረገባቸውን ቦታዎች ያስተካክሉ።",
  errors: {
    spaceId: "ሜዳ ይምረጡ።",
    date: { required: "ቀን ይምረጡ።", "too-far-back": `ባለፉት ${RENTAL_LIMITS.daysBack} ቀናት ውስጥ ያለ ቀን ይምረጡ።`, "too-far-ahead": "ከዛሬ ጀምሮ በአንድ ዓመት ውስጥ ያለ ቀን ይምረጡ።" },
    time: "የሚጀምርበትን ሰዓት ይምረጡ።",
    minutes: "ርዝመቱን ይምረጡ።",
    price: { required: "ዋጋውን ያስገቡ፤ ነፃ ከሆነ 0 ያስገቡ።", invalid: "እንደ 1500 ወይም 1500.50 ያለ እስከ 100,000 የሚደርስ ዋጋ ያስገቡ።" },
    paid: { invalid: "እንደ 500 ያለ ከ0 በላይ መጠን ያስገቡ።", "too-much": "ይህ ከዋጋው ይበልጣል።", "nothing-to-pay": "በዚህ ዋጋ የሚከፈል ነገር የለም።" },
  },
  belowPaid: (amount) => `አስቀድመው ${amount} ከፍለዋል። መጀመሪያ ያንን ክፍያ ይቀልብሱ፣ ወይም ዋጋውን ከዚያ አያሳንሱ።`,
  refusals: {
    "not-partner": "ከእንግዲህ የዚህ መለያ አባል አይደሉም።",
    "not-allowed": "ይህ በእርስዎ የሥራ ድርሻ ውስጥ አይካተትም። ባለቤቱን ይጠይቁ።",
    "not-yours": "ይህን ኪራይ መቀየር አይችሉም።",
    paused: "Meda ይህን መለያ ለጊዜው ስላቆመው ቦታ ማስያዝ አይችሉም።",
    "no-owner": "ይህ መለያ አሁን ባለቤት የለውም። መጀመሪያ Meda ባለቤት እንዲጋብዝ ይጠይቁ።",
    "no-place": "መጀመሪያ በቅንብሮች ውስጥ ቦታዎ የት እንደሆነ ያስገቡ።",
    cancelled: "ይህ ኪራይ አስቀድሞ ተሰርዟል።",
  },
});

/** The error under a field of the form. */
export function rentalFieldError(errors: RentalErrors, field: Exclude<keyof RentalErrors, "name" | "phone">, locale: Locale): string | null {
  const problem: Problem | undefined = errors[field];
  if (!problem) return null;
  const words: string | Partial<Record<Problem, string>> = PITCH_BOOKING_COPY[locale].errors[field];
  return typeof words === "string" ? words : (words[problem] ?? null);
}

/** What to call something that is on a pitch: a rented one has no title of its own. */
export function slotName(slot: Pick<Slot, "title" | "isRental">, locale: Locale): string {
  return slot.isRental ? PITCH_BOOKING_COPY[locale].name : slot.title;
}

/** The same for the partner's team, who know their guests: a rented pitch goes by who has it. */
export function eventName(event: { title: string; isRental: boolean; renterName: string | null }, locale: Locale): string {
  return event.isRental ? (event.renterName ?? PITCH_BOOKING_COPY[locale].unknownGuest) : event.title;
}

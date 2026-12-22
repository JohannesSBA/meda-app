import { HAND_BOOKING_LIMITS, type HandBookingField } from "@/lib/bookings/hand-form";
import type { HandBookingRefusal, HandCancelRefusal } from "@/lib/bookings/hand-rules";
import { defineCopies } from "@/lib/i18n/copy";

type Refusal = Exclude<HandBookingRefusal, "not-enough-spots"> | HandCancelRefusal | "not-yours" | "already-booked";

/** Words for bookings a partner's team makes by hand (MED-34). */
const en = {
  add: "Add a booking",
  addHint: "For someone who called or walked in. They don't need a Meda account.",
  labels: { name: "Guest's name", phone: "Phone (optional)", spots: "Spots", email: "Email (optional)", notes: "Notes (optional)" } satisfies Record<HandBookingField, string>,
  phoneHint: "The same number is the same guest next time.",
  notesHint: "Only your team sees these.",
  submit: "Add booking",
  adding: "Adding…",
  added: (name: string, spots: number) => (spots === 1 ? `${name} is booked for 1 spot.` : `${name} is booked for ${spots} spots.`),
  byHand: "Added by hand",
  change: "Change",
  changeFor: (name: string) => `Change ${name}'s booking`,
  saveSpots: "Save spots",
  saving: "Saving…",
  saved: "Saved.",
  cancel: "Cancel booking",
  cancelFor: (name: string) => `Cancel ${name}'s booking`,
  cancelling: "Cancelling…",
  tellThem: "Meda can't reach guests you added by hand, so tell them yourself.",
  checkFields: "Check the marked fields.",
  fieldErrors: {
    name: `Enter a name of up to ${HAND_BOOKING_LIMITS.nameMax} characters.`,
    phone: "Enter a phone number like 0911 234 567, or leave it empty.",
    spots: "Enter a whole number, at least 1.",
    email: "Enter an email address like name@example.com, or leave it empty.",
    notes: `Use up to ${HAND_BOOKING_LIMITS.notesMax} characters.`,
  } satisfies Record<HandBookingField, string>,
  notEnough: (left: number) => (left === 0 ? "This event is full." : left === 1 ? "Only 1 spot is left." : `Only ${left} spots are left.`),
  refusals: {
    cancelled: "This event is cancelled.",
    ended: "This event has ended, so its bookings can't change.",
    paused: "Meda has paused this account, so you can't add bookings.",
    "on-hold": "Meda has stopped bookings for this event while it checks it.",
    "invalid-spots": "Enter a whole number, at least 1.",
    "no-booking": "This booking is already cancelled.",
    "checked-in": "This guest is already checked in, so the booking can't be cancelled.",
    "not-yours": "You no longer run this event.",
    "already-booked": "A guest with this phone number already has a booking here. Change that one instead.",
  } satisfies Record<Refusal, string>,
};

/** The Amharic is a draft for a native speaker to check. */
export const HAND_BOOKING_COPY = defineCopies(en, {
  add: "ቦታ ያስይዙ",
  addHint: "ደውለው ወይም በአካል ለመጡ ሰዎች። የMeda መለያ አያስፈልጋቸውም።",
  labels: { name: "የእንግዳው ስም", phone: "ስልክ (አማራጭ)", spots: "የቦታ ብዛት", email: "ኢሜይል (አማራጭ)", notes: "ማስታወሻ (አማራጭ)" },
  phoneHint: "ተመሳሳይ ቁጥር በሚቀጥለው ጊዜም ያው እንግዳ ነው።",
  notesHint: "የሚያዩት የእርስዎ ቡድን አባላት ብቻ ናቸው።",
  submit: "ቦታውን ያስይዙ",
  adding: "በመጨመር ላይ…",
  added: (name, spots) => `ለ${name} ${spots} ቦታ ተይዟል።`,
  byHand: "በእጅ የተጨመረ",
  change: "ቀይር",
  changeFor: (name) => `የ${name}ን ቦታ ይቀይሩ`,
  saveSpots: "የቦታ ብዛቱን አስቀምጥ",
  saving: "በማስቀመጥ ላይ…",
  saved: "ተቀምጧል።",
  cancel: "ቦታውን ሰርዝ",
  cancelFor: (name) => `የ${name}ን ቦታ ይሰርዙ`,
  cancelling: "በመሰረዝ ላይ…",
  tellThem: "Meda በእጅ የጨመሯቸውን እንግዶች ማግኘት አይችልም፤ ስለዚህ እርስዎ ይንገሯቸው።",
  checkFields: "ምልክት የተደረገባቸውን ያስተካክሉ።",
  fieldErrors: {
    name: `እስከ ${HAND_BOOKING_LIMITS.nameMax} ቁምፊ ያለው ስም ያስገቡ።`,
    phone: "እንደ 0911 234 567 ያለ ስልክ ቁጥር ያስገቡ፣ ወይም ባዶ ይተዉት።",
    spots: "ቢያንስ 1 የሆነ ሙሉ ቁጥር ያስገቡ።",
    email: "እንደ name@example.com ያለ ኢሜይል ያስገቡ፣ ወይም ባዶ ይተዉት።",
    notes: `እስከ ${HAND_BOOKING_LIMITS.notesMax} ቁምፊ ይጠቀሙ።`,
  },
  notEnough: (left) => (left === 0 ? "ይህ ዝግጅት ሞልቷል።" : `የቀረው ${left} ቦታ ብቻ ነው።`),
  refusals: {
    cancelled: "ይህ ዝግጅት ተሰርዟል።",
    ended: "ይህ ዝግጅት ስላበቃ የተያዙ ቦታዎች ሊቀየሩ አይችሉም።",
    paused: "Meda ይህን መለያ ለጊዜው ስላቆመው ቦታ ማስያዝ አይችሉም።",
    "on-hold": "Meda ዝግጅቱን እስኪያጣራ ድረስ ቦታ ማስያዝ አቁሟል።",
    "invalid-spots": "ቢያንስ 1 የሆነ ሙሉ ቁጥር ያስገቡ።",
    "no-booking": "ይህ ቦታ አስቀድሞ ተሰርዟል።",
    "checked-in": "ይህ እንግዳ አስቀድሞ ስለገባ ቦታው ሊሰረዝ አይችልም።",
    "not-yours": "ከእንግዲህ ይህን ዝግጅት አያስተዳድሩም።",
    "already-booked": "ይህ ስልክ ቁጥር ያለው እንግዳ እዚህ አስቀድሞ ቦታ ይዟል። ያንን ይቀይሩ።",
  },
});

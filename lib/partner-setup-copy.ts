import { defineCopies } from "@/lib/i18n/copy";
import type { PartnerOffer } from "@/lib/organizations/setup-rules";

/** Words in the setup wizard for a new partner's owner (MED-76). */
const en = {
  metaTitle: "Set up your account · Meda",
  loading: "Loading",
  progress: (step: number, of: number) => `Step ${step} of ${of}`,
  back: "Back",
  next: "Continue",
  saving: "Saving…",
  skip: "Skip for now",
  finish: "Go to the calendar",
  later: "Finish later",
  /** On a step the partner's own data already shows as done. */
  done: "You've already done this. You can change it at any time.",
  welcome: {
    title: (partner: string) => `Welcome, ${partner}`,
    body: "A few questions, and you're ready for your first booking.",
    question: "What do you do?",
    offers: {
      pitches: { label: "Rent out pitches", hint: "People book a whole pitch or hall by the hour." },
      events: { label: "Run events", hint: "People book a spot at a game, class or meetup you plan." },
      both: { label: "Both", hint: "Some hours are for rent, others are for your own events." },
    } satisfies Record<PartnerOffer, { label: string; hint: string }>,
    required: "Choose what you do, or skip this for now.",
  },
  steps: {
    pitches: { title: "Add your pitches", body: "List each pitch or hall people can book, then set its opening hours and price.", open: "Add pitches in Settings" },
    place: { title: "Where are you?", body: "Your bookings show this place to guests. A pitch can't be booked until it's set.", open: "Set your place in Settings" },
    team: { title: "Does anyone else work here?", body: "Invite them and choose what each one can do. If it's just you, skip this.", open: "Invite people in Settings" },
    first: { title: "Put something on your calendar", body: "Start with a real booking or event you have coming up.", bookPitch: "Book a pitch", addEvent: "Add an event" },
  },
};

/** The Amharic is a draft for a native speaker to check. */
export const PARTNER_SETUP_COPY = defineCopies(en, {
  metaTitle: "መለያዎን ያዋቅሩ · Meda",
  loading: "በመጫን ላይ",
  progress: (step, of) => `ደረጃ ${step} ከ${of}`,
  back: "ተመለስ",
  next: "ቀጥል",
  saving: "በማስቀመጥ ላይ…",
  skip: "ለአሁን እለፍ",
  finish: "ወደ ቀን መቁጠሪያው ሂድ",
  later: "በኋላ እጨርሳለሁ",
  done: "ይህን አስቀድመው ጨርሰዋል። በማንኛውም ጊዜ መቀየር ይችላሉ።",
  welcome: {
    title: (partner) => `እንኳን ደህና መጡ፣ ${partner}`,
    body: "ጥቂት ጥያቄዎችን ይመልሱ፣ ከዚያ ለመጀመሪያው ቦታ ማስያዣ ዝግጁ ነዎት።",
    question: "ምን ይሠራሉ?",
    offers: {
      pitches: { label: "ሜዳ እናከራያለን", hint: "ሰዎች ሙሉ ሜዳ ወይም አዳራሽ በሰዓት ይይዛሉ።" },
      events: { label: "ዝግጅቶችን እናዘጋጃለን", hint: "ሰዎች እርስዎ ባቀዱት ጨዋታ፣ ትምህርት ወይም ስብሰባ ላይ ቦታ ይይዛሉ።" },
      both: { label: "ሁለቱንም", hint: "አንዳንድ ሰዓቶች ለኪራይ፣ ሌሎቹ ለራስዎ ዝግጅቶች ናቸው።" },
    },
    required: "ምን እንደሚሠሩ ይምረጡ፣ ወይም ለአሁን ይለፉት።",
  },
  steps: {
    pitches: { title: "ሜዳዎችዎን ይጨምሩ", body: "ሰዎች ሊይዙት የሚችሉትን እያንዳንዱን ሜዳ ወይም አዳራሽ ይዘርዝሩ፣ ከዚያ የሚከፈትበትን ሰዓትና ዋጋውን ያስገቡ።", open: "በቅንብሮች ውስጥ ሜዳ ጨምር" },
    place: { title: "የት ነው ያላችሁት?", body: "ቦታ የያዙ እንግዶች ይህን አድራሻ ያያሉ። እስኪገባ ድረስ ሜዳ ማስያዝ አይቻልም።", open: "በቅንብሮች ውስጥ ቦታውን አስገባ" },
    team: { title: "ሌላ እዚህ የሚሠራ ሰው አለ?", body: "ይጋብዟቸውና እያንዳንዱ ምን ማድረግ እንደሚችል ይምረጡ። ብቻዎን ከሆኑ ይለፉት።", open: "በቅንብሮች ውስጥ ሰዎችን ጋብዝ" },
    first: { title: "በቀን መቁጠሪያዎ ላይ አንድ ነገር ያስገቡ", body: "በቅርቡ ባለዎት እውነተኛ ቦታ ማስያዣ ወይም ዝግጅት ይጀምሩ።", bookPitch: "ሜዳ ያስይዙ", addEvent: "ዝግጅት ጨምር" },
  },
});

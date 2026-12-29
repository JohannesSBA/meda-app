import { defineCopies } from "@/lib/i18n/copy";
import type { FirstScreen, FirstThing, Start } from "@/lib/organizations/first-thing";

/** What a workspace screen says before there is anything on it (MED-83). */
const en = {
  screens: {
    calendar: { title: "Your calendar is empty", body: "Every booking and event shows here on its day, so you see at a glance what is still free." },
    events: { title: "No events yet", body: "Matches, classes and tournaments that people book a spot on show here." },
    bookings: { title: "No bookings yet", body: "Everyone who books shows here, with the time and whether they've paid." },
    guests: { title: "No guests yet", body: "A guest is saved with their first booking. After that you have their number, their visits and what they've paid." },
    money: { title: "Nothing written down yet", body: "Write down what you spend, like water, salaries and repairs, and you see what is left at the end of the month." },
    reports: { title: "No numbers yet", body: "Once there are bookings, expenses or income, you see here what came in, how full the pitches are and who still has to pay." },
  } satisfies Record<FirstScreen, { title: string; body: string }>,
  starts: {
    "book-pitch": "Book a pitch",
    "add-event": "Add an event",
    "open-events": "Open your events",
    "add-pitch": "Add a pitch",
    "set-place": "Set the venue's place",
    "write-expense": "Write down an expense",
  } satisfies Record<Start, string>,
  /** Why the button isn't "Book a pitch" yet, or what the owner still has to do. */
  first: {
    "add-pitch": "Add your first pitch, and you can start booking it.",
    "set-place": "Say where the venue is, and you can start booking your pitches.",
    "open-events": "Open an event to add a guest yourself or to share its link.",
  } satisfies Partial<Record<Start, string>>,
  waitsFor: {
    pitches: "Pitches can't be booked yet, because none has been added. Ask the owner to add one in Settings.",
    place: "Pitches can't be booked yet, because the venue's place isn't set. Ask the owner to set it in Settings.",
  } satisfies Record<NonNullable<FirstThing["waitsFor"]>, string>,
};

/** Amharic is a draft until a native speaker has read it (issue #35). */
export const FIRST_THING_COPY = defineCopies(en, {
  screens: {
    calendar: { title: "የቀን መቁጠሪያዎ ባዶ ነው", body: "እያንዳንዱ የተያዘ ቦታና ዝግጅት በቀኑ እዚህ ይታያል፣ ስለዚህ ምን ክፍት እንደሆነ ወዲያው ያያሉ።" },
    events: { title: "እስካሁን ዝግጅት የለም", body: "ሰዎች ቦታ የሚይዙባቸው ግጥሚያዎች፣ ትምህርቶችና ውድድሮች እዚህ ይታያሉ።" },
    bookings: { title: "እስካሁን የተያዘ ቦታ የለም", body: "ቦታ የያዘ ሁሉ ከሰዓቱና ከከፈለ ወይም ካልከፈለ ጋር እዚህ ይታያል።" },
    guests: { title: "እስካሁን እንግዶች የሉም", body: "እንግዳ በመጀመሪያው ቦታ ሲይዝ ይመዘገባል። ከዚያ በኋላ ስልኩን፣ የመጣባቸውን ጊዜያትና የከፈለውን ያገኛሉ።" },
    money: { title: "እስካሁን የተመዘገበ ነገር የለም", body: "እንደ ውሃ፣ ደመወዝና ጥገና ያሉ ወጪዎችን ይመዝግቡ፣ በወሩ መጨረሻ ምን እንደተረፈ ያያሉ።" },
    reports: { title: "እስካሁን ቁጥሮች የሉም", body: "የተያዙ ቦታዎች፣ ወጪዎች ወይም ገቢ ሲኖሩ፣ ምን እንደገባ፣ ሜዳዎቹ ምን ያህል እንደተያዙና ማን መክፈል እንደሚቀረው እዚህ ያያሉ።" },
  },
  starts: {
    "book-pitch": "ሜዳ ያስይዙ",
    "add-event": "ዝግጅት ይጨምሩ",
    "open-events": "ዝግጅቶችዎን ይክፈቱ",
    "add-pitch": "ሜዳ ይጨምሩ",
    "set-place": "የቦታውን አድራሻ ያስገቡ",
    "write-expense": "ወጪ ይመዝግቡ",
  },
  first: {
    "add-pitch": "የመጀመሪያውን ሜዳ ይጨምሩ፣ ከዚያ ማስያዝ ይችላሉ።",
    "set-place": "ቦታው የት እንደሆነ ይንገሩን፣ ከዚያ ሜዳዎችዎን ማስያዝ ይችላሉ።",
    "open-events": "እንግዳ ራስዎ ለመጨመር ወይም ሊንኩን ለማጋራት ዝግጅት ይክፈቱ።",
  },
  waitsFor: {
    pitches: "ሜዳ ስላልተጨመረ ገና ማስያዝ አይቻልም። ባለቤቱ በቅንብሮች ውስጥ እንዲጨምር ይጠይቁ።",
    place: "የቦታው አድራሻ ስላልተሞላ ሜዳ ገና ማስያዝ አይቻልም። ባለቤቱ በቅንብሮች ውስጥ እንዲሞላ ይጠይቁ።",
  },
});

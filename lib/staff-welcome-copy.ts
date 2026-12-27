import { defineCopies } from "@/lib/i18n/copy";
import type { StaffRole } from "@/lib/organizations/rules";
import type { firstScreen, StaffTask, StaffWelcome } from "@/lib/organizations/staff-welcome";

/** The screen that welcomes someone new on a partner's staff (MED-82). */
const en = {
  title: (partner: string) => `Welcome to ${partner}`,
  roles: {
    manager: "You're a manager here. You run events, take bookings, and write down expenses and income.",
    receptionist: "You're a receptionist here. You take bookings and payments, and check guests in.",
    accountant: "You're an accountant here. You read the reports, and write down expenses and income.",
  } satisfies Record<StaffRole, string>,
  tasksTitle: "What you'll do most",
  tasks: {
    "book-pitch": { name: "Book a pitch", hint: "For someone who calls or walks in." },
    "add-event": { name: "Add an event", hint: "Guests can book it once you share it." },
    "find-guest": { name: "Find a guest", hint: "Their number, and what they booked and paid." },
    "check-in": { name: "Check people in", hint: "Open the event they came for, then scan their ticket or pick their name." },
    "write-expense": { name: "Write down an expense", hint: "Water, salaries, repairs and the like." },
    "see-reports": { name: "See the reports", hint: "What was booked, paid and spent." },
    "download-numbers": { name: "Download the numbers", hint: "At the end of the reports, as files for Excel." },
  } satisfies Record<StaffTask, { name: string; hint: string }>,
  missingTitle: "Pitches can't be booked yet",
  missing: {
    pitches: "No pitch has been added.",
    place: "It isn't set where the venue is.",
  } satisfies Record<StaffWelcome["missing"][number], string>,
  askOwner: "Only the owner can do this, in Settings. Ask them to.",
  open: { calendar: "Open the calendar", reports: "Open the reports" } satisfies Record<ReturnType<typeof firstScreen>, string>,
  /** In Settings, back to this screen. */
  settings: { title: "Your role", open: "See what you can do here" },
};

/** Amharic is a draft until a native speaker has read it (issue #35). */
export const STAFF_WELCOME_COPY = defineCopies(en, {
  title: (partner) => `ወደ ${partner} እንኳን ደህና መጡ`,
  roles: {
    manager: "እዚህ ሥራ አስኪያጅ ነዎት። ዝግጅቶችን ይመራሉ፣ ቦታ ያስይዛሉ፣ ወጪና ገቢም ይመዘግባሉ።",
    receptionist: "እዚህ እንግዳ ተቀባይ ነዎት። ቦታ ያስይዛሉ፣ ክፍያ ይቀበላሉ፣ እንግዶችንም ያስገባሉ።",
    accountant: "እዚህ ሒሳብ ሠራተኛ ነዎት። ሪፖርቶችን ያያሉ፣ ወጪና ገቢም ይመዘግባሉ።",
  },
  tasksTitle: "ብዙ ጊዜ የሚሠሩት",
  tasks: {
    "book-pitch": { name: "ሜዳ ያስይዙ", hint: "ለሚደውል ወይም በአካል ለሚመጣ ሰው።" },
    "add-event": { name: "ዝግጅት ይጨምሩ", hint: "ካጋሩት በኋላ እንግዶች ቦታ መያዝ ይችላሉ።" },
    "find-guest": { name: "እንግዳ ይፈልጉ", hint: "ስልክ ቁጥራቸው፣ ያስያዙትና የከፈሉት።" },
    "check-in": { name: "ተሳታፊዎችን ያስገቡ", hint: "የመጡበትን ዝግጅት ይክፈቱ፣ ከዚያ ቲኬታቸውን ይቃኙ ወይም ስማቸውን ይምረጡ።" },
    "write-expense": { name: "ወጪ ይመዝግቡ", hint: "ውሃ፣ ደመወዝ፣ ጥገናና የመሳሰሉት።" },
    "see-reports": { name: "ሪፖርቶችን ይመልከቱ", hint: "የተያዘው፣ የተከፈለውና የወጣው።" },
    "download-numbers": { name: "ቁጥሮቹን ያውርዱ", hint: "በሪፖርቶቹ መጨረሻ ላይ፣ ለExcel የሚሆኑ ፋይሎች።" },
  },
  missingTitle: "ሜዳ ማስያዝ ገና አይቻልም",
  missing: { pitches: "ምንም ሜዳ አልተጨመረም።", place: "ቦታው የት እንደሆነ አልተሞላም።" },
  askOwner: "ይህን በቅንብሮች ውስጥ ማድረግ የሚችሉት ባለቤቱ ብቻ ናቸው። ይጠይቋቸው።",
  open: { calendar: "ቀን መቁጠሪያውን ክፈት", reports: "ሪፖርቶቹን ክፈት" },
  settings: { title: "የሥራ ድርሻዎ", open: "እዚህ ማድረግ የሚችሉትን ይመልከቱ" },
});

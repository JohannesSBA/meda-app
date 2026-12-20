import { defineCopies } from "@/lib/i18n/copy";
import type { ReportReason, ReportRefusal } from "@/lib/reports/rules";

/** Words for reporting an event (issue #85) and for the admin's reports page. */
const report_copy_en = {
  open: "Report this event",
  heading: "What's wrong with this event?",
  help: "Meda looks at every report. The host isn't told who reported. If several guests who booked report it, bookings pause until Meda has looked.",
  reasons: {
    fake: "It looks fake or like a scam",
    "host-no-show": "The host didn't show up",
    "wrong-details": "The time, place or price is wrong",
    unsafe: "It seems unsafe",
    other: "Something else",
  } satisfies Record<ReportReason, string>,
  note: "Anything Meda should know (optional)",
  send: "Send report",
  sending: "Sending…",
  sent: "Thanks. Meda will look into it.",
  alreadySent: "You reported this event. Meda will look into it.",
  refusals: {
    "not-found": "We couldn't find that event.",
    host: "You can't report your own event.",
    cancelled: "This event was cancelled, so there's nothing to report.",
    "already-reported": "You already reported this event.",
    "too-many": "You've sent a lot of reports today. Try again tomorrow, or contact Meda.",
    invalid: "Choose what's wrong with the event.",
  } satisfies Record<ReportRefusal | "invalid", string>,
  admin: {
    metaTitle: "Reported events · Meda admin",
    title: "Reported events",
    intro: "Events guests reported. When enough guests who booked report one, its bookings and payments pause and its payout is held until you look.",
    loading: "Loading reported events",
    empty: "No open reports.",
    paused: "Sales paused",
    hostedBy: (name: string) => `Hosted by ${name}`,
    noHost: "No host on record",
    reportCount: (count: number, booked: number) => `${count} ${count === 1 ? "report" : "reports"}, ${booked} from guests who booked`,
    booked: "Booked",
    reporter: (name: string | null) => name ?? "Deleted account",
    dismiss: "Dismiss reports",
    dismissLabel: (title: string) => `Dismiss the reports on ${title} and reopen sales`,
    remove: "Remove event",
    removeLabel: (title: string) => `Find ${title} on the admin page to remove it and refund everyone`,
    error: {
      title: "Reported events didn't load",
      body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
      retry: "Try again",
    },
    notices: {
      dismissed: "Reports dismissed. Sales are open again and the host was told.",
      "no-event": "That event no longer exists.",
      "no-reports": "That event has no open reports.",
    },
  },
} as const;

export type ReportNotice = keyof (typeof report_copy_en)["admin"]["notices"];

/** The notice named in the page's `?notice=`, or null for anything else. */
export function parseReportNotice(value: unknown): ReportNotice | null {
  return typeof value === "string" && Object.hasOwn(report_copy_en.admin.notices, value) ? (value as ReportNotice) : null;
}

/** The same words in Amharic. The Amharic is a draft for a native speaker to check. */
export const REPORT_COPY = defineCopies(report_copy_en, {
  open: "ይህን ዝግጅት ሪፖርት ያድርጉ",
  heading: "በዚህ ዝግጅት ላይ ምን ችግር አለ?",
  help: "Meda እያንዳንዱን ሪፖርት ያያል። ማን ሪፖርት እንዳደረገ ለአዘጋጁ አይነገርም። ቦታ የያዙ በርካታ እንግዶች ሪፖርት ካደረጉ Meda እስኪያጣራ ድረስ ቦታ ማስያዝ ይቆማል።",
  reasons: {
    fake: "ሐሰተኛ ወይም ማጭበርበሪያ ይመስላል",
    "host-no-show": "አዘጋጁ አልመጣም",
    "wrong-details": "ሰዓቱ፣ ቦታው ወይም ዋጋው ትክክል አይደለም",
    unsafe: "አደገኛ ይመስላል",
    other: "ሌላ ነገር",
  },
  note: "Meda ማወቅ ያለበት ነገር (አማራጭ)",
  send: "ሪፖርት ይላኩ",
  sending: "በመላክ ላይ…",
  sent: "እናመሰግናለን። Meda ያጣራዋል።",
  alreadySent: "ይህን ዝግጅት ሪፖርት አድርገዋል። Meda ያጣራዋል።",
  refusals: {
    "not-found": "ያንን ዝግጅት ማግኘት አልቻልንም።",
    host: "የራስዎን ዝግጅት ሪፖርት ማድረግ አይችሉም።",
    cancelled: "ይህ ዝግጅት ተሰርዟል፤ ሪፖርት የሚደረግ ነገር የለም።",
    "already-reported": "ይህን ዝግጅት አስቀድመው ሪፖርት አድርገዋል።",
    "too-many": "ዛሬ ብዙ ሪፖርቶችን ልከዋል። ነገ እንደገና ይሞክሩ ወይም Medaን ያግኙ።",
    invalid: "በዝግጅቱ ላይ ያለውን ችግር ይምረጡ።",
  },
  admin: {
    metaTitle: "ሪፖርት የተደረጉ ዝግጅቶች · Meda አስተዳዳሪ",
    title: "ሪፖርት የተደረጉ ዝግጅቶች",
    intro: "እንግዶች ሪፖርት ያደረጓቸው ዝግጅቶች። ቦታ የያዙ በቂ እንግዶች ሪፖርት ሲያደርጉ ቦታ ማስያዝና ክፍያ ይቆማል፤ የአዘጋጁ ክፍያም እርስዎ እስኪያዩት ይያዛል።",
    loading: "ሪፖርት የተደረጉ ዝግጅቶች እየተጫኑ ነው",
    empty: "ክፍት ሪፖርቶች የሉም።",
    paused: "ሽያጭ ቆሟል",
    hostedBy: (name: string) => `አዘጋጅ፦ ${name}`,
    noHost: "የተመዘገበ አዘጋጅ የለም",
    reportCount: (count: number, booked: number) => `${count} ሪፖርቶች፤ ${booked}ቱ ቦታ ከያዙ እንግዶች`,
    booked: "ቦታ ይዟል",
    reporter: (name: string | null) => name ?? "የተሰረዘ መለያ",
    dismiss: "ሪፖርቶቹን ውድቅ ያድርጉ",
    dismissLabel: (title: string) => `በ${title} ላይ ያሉትን ሪፖርቶች ውድቅ አድርገው ሽያጩን ይክፈቱ`,
    remove: "ዝግጅቱን ያስወግዱ",
    removeLabel: (title: string) => `${title}ን አስወግደው ለሁሉም ገንዘብ ለመመለስ በአስተዳዳሪ ገጹ ላይ ይፈልጉት`,
    error: {
      title: "ሪፖርት የተደረጉ ዝግጅቶች አልተጫኑም",
      body: "በእኛ በኩል ችግር ተፈጥሯል፤ ተነግሮናል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
      retry: "እንደገና ይሞክሩ",
    },
    notices: {
      dismissed: "ሪፖርቶቹ ውድቅ ሆነዋል። ሽያጩ እንደገና ተከፍቷል፤ ለአዘጋጁም ተነግሯል።",
      "no-event": "ያ ዝግጅት ከእንግዲህ የለም።",
      "no-reports": "ያ ዝግጅት ክፍት ሪፖርቶች የሉትም።",
    },
  },
});

import { formatEtb } from "@/lib/format";
import { defineCopies } from "@/lib/i18n/copy";
import type { ReviewFlag } from "@/lib/review/rules";

/** Words for the admin's list of events held by red flags (issue #86). */
const review_copy_en = {
  metaTitle: "Events to check · Meda admin",
  title: "Events to check",
  intro: "Paid events that tripped a red flag. They aren't listed and can't take bookings or payments until you let them go live. If one is a scam, remove it from the admin page: everyone who paid is refunded.",
  loading: "Loading events to check",
  empty: "No events waiting to be checked.",
  flagsLabel: "Red flags",
  flags: {
    "new-account-high-price": "New account with a high price",
    "many-paid-events": "Many paid events at once",
    "shared-payout-account": "Payout account matches another account's",
    "changed-after-sales": "Date or place changed after guests paid",
  } satisfies Record<ReviewFlag, string>,
  hostedBy: (name: string) => `Hosted by ${name}`,
  noHost: "No host on record",
  hostSince: (date: string) => `on Meda since ${date}`,
  price: (santim: number, capacity: number) => `${formatEtb(santim)} a spot, ${capacity} spots`,
  paidGuests: (count: number) => (count === 1 ? "1 guest paid" : `${count} guests paid`),
  held: (when: string) => `Held ${when}`,
  approve: "Let it go live",
  approveLabel: (title: string) => `Let ${title} go live`,
  remove: "Remove event",
  removeLabel: (title: string) => `Find ${title} on the admin page to remove it and refund everyone`,
  error: {
    title: "Events to check didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
  notices: {
    cleared: "The event is live and the host was told.",
    "no-event": "That event no longer exists.",
    "not-held": "That event isn't waiting to be checked any more.",
  },
} as const;

export type ReviewNotice = keyof (typeof review_copy_en)["notices"];

/** The notice named in the page's `?notice=`, or null for anything else. */
export function parseReviewNotice(value: unknown): ReviewNotice | null {
  return typeof value === "string" && Object.hasOwn(review_copy_en.notices, value) ? (value as ReviewNotice) : null;
}

/** The same words in Amharic. The Amharic is a draft for a native speaker to check. */
export const REVIEW_COPY = defineCopies(review_copy_en, {
  metaTitle: "የሚጣሩ ዝግጅቶች · Meda አስተዳዳሪ",
  title: "የሚጣሩ ዝግጅቶች",
  intro: "አጠራጣሪ ምልክት ያሳዩ የሚከፈልባቸው ዝግጅቶች። ይፋ እስኪያደርጓቸው ድረስ በዝርዝሩ ላይ አይታዩም፤ ቦታ ማስያዝም ሆነ ክፍያ አይቀበሉም። ማጭበርበሪያ ከሆነ ከአስተዳዳሪ ገጹ ያስወግዱት፤ የከፈሉ ሁሉ ገንዘባቸው ይመለሳል።",
  loading: "የሚጣሩ ዝግጅቶች እየተጫኑ ነው",
  empty: "የሚጣራ ዝግጅት የለም።",
  flagsLabel: "አጠራጣሪ ምልክቶች",
  flags: {
    "new-account-high-price": "አዲስ መለያ ከከፍተኛ ዋጋ ጋር",
    "many-paid-events": "በአንድ ጊዜ ብዙ የሚከፈልባቸው ዝግጅቶች",
    "shared-payout-account": "የክፍያ መቀበያ ሂሳቡ ከሌላ መለያ ጋር ይመሳሰላል",
    "changed-after-sales": "እንግዶች ከከፈሉ በኋላ ቀኑ ወይም ቦታው ተቀይሯል",
  },
  hostedBy: (name: string) => `አዘጋጅ፦ ${name}`,
  noHost: "የተመዘገበ አዘጋጅ የለም",
  hostSince: (date: string) => `ከ${date} ጀምሮ Meda ላይ`,
  price: (santim: number, capacity: number) => `ለአንድ ቦታ ${formatEtb(santim, "am")}፣ ${capacity} ቦታዎች`,
  paidGuests: (count: number) => `${count} እንግዶች ከፍለዋል`,
  held: (when: string) => `የተያዘው ${when}`,
  approve: "ይፋ ያድርጉት",
  approveLabel: (title: string) => `${title}ን ይፋ ያድርጉት`,
  remove: "ዝግጅቱን ያስወግዱ",
  removeLabel: (title: string) => `${title}ን አስወግደው ለሁሉም ገንዘብ ለመመለስ በአስተዳዳሪ ገጹ ላይ ይፈልጉት`,
  error: {
    title: "የሚጣሩ ዝግጅቶች አልተጫኑም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፤ ተነግሮናል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
  notices: {
    cleared: "ዝግጅቱ ይፋ ሆኗል፤ ለአዘጋጁም ተነግሯል።",
    "no-event": "ያ ዝግጅት ከእንግዲህ የለም።",
    "not-held": "ያ ዝግጅት ከእንግዲህ የሚጣራ አይደለም።",
  },
});

import { defineCopies } from "@/lib/i18n/copy";
import type { PayoutReviewReason } from "@/lib/payouts/release";

/** What the admin payouts page can report after a decision (issue #82). */
export const PAYOUT_REVIEW_NOTICES = ["released", "stopped", "not-in-review"] as const;
export type PayoutReviewNotice = (typeof PAYOUT_REVIEW_NOTICES)[number];

export function parsePayoutReviewNotice(value: unknown): PayoutReviewNotice | null {
  return typeof value === "string" && (PAYOUT_REVIEW_NOTICES as readonly string[]).includes(value) ? (value as PayoutReviewNotice) : null;
}

/** Words on the admin payouts page (issue #82). */
const en = {
  metaTitle: "Payouts to check · Meda",
  title: "Payouts to check",
  intro:
    "Money Meda held for hosts who aren't verified yet, for events that are over but didn't clearly happen. Release it if the event took place. If it didn't, stop it: every guest's payment is then owed back and goes on the refunds list.",
  loading: "Loading payouts",
  listLabel: "Payouts under review",
  reasons: {
    "few-check-ins": (scanned: string) => `Few tickets scanned at the door${scanned}`,
    "host-banned": () => "The host is banned",
    reported: () => "Guests reported the event",
    "in-review": () => "Red flags sent the event to review and no admin has cleared it",
  } satisfies Record<PayoutReviewReason, (scanned: string) => string>,
  deletedEvent: "A deleted event",
  amount: (amount: string, fee: string) => `${amount} to the host (Meda's fee ${fee})`,
  dueOn: (date: string) => `Due ${date}`,
  release: "Release",
  releaseLabel: (title: string) => `Release the payout for ${title}`,
  stop: "Stop",
  stopLabel: (title: string) => `Stop the payout for ${title}`,
  notices: {
    released: "Payout released. It goes out with the next payout run.",
    stopped: "Payout stopped. Its guests' payments are on the refunds list now.",
    "not-in-review": "Someone already decided that payout.",
  } satisfies Record<PayoutReviewNotice, string>,
  empty: "Nothing to check. Payouts land here when few tickets were scanned or the host was banned.",
  error: {
    title: "The payouts didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
};

const am: typeof en = {
  metaTitle: "የሚጣሩ ክፍያዎች · Meda",
  title: "የሚጣሩ ክፍያዎች",
  intro:
    "Meda ገና ላልተረጋገጡ አዘጋጆች የያዘው ገንዘብ፣ ላለፉ ግን በግልጽ መካሄዳቸው ላልታየ ዝግጅቶች። ዝግጅቱ ከተካሄደ ይልቀቁት። ካልተካሄደ ያቁሙት፤ ከዚያ የእያንዳንዱ እንግዳ ክፍያ ተመላሽ ይሆናል፣ በተመላሽ ዝርዝሩም ላይ ይታያል።",
  loading: "ክፍያዎችን በመጫን ላይ",
  listLabel: "በማጣራት ላይ ያሉ ክፍያዎች",
  reasons: {
    "few-check-ins": (scanned: string) => `በበሩ ላይ የተቃኙ ትኬቶች ጥቂት ናቸው${scanned}`,
    "host-banned": () => "አዘጋጁ ታግዷል",
    reported: () => "እንግዶች ዝግጅቱን ሪፖርት አድርገዋል",
    "in-review": () => "አጠራጣሪ ምልክቶች ዝግጅቱን ለማጣራት ልከውታል፤ እስካሁን አስተዳዳሪ አልፈቀደውም",
  },
  deletedEvent: "የተሰረዘ ዝግጅት",
  amount: (amount: string, fee: string) => `${amount} ለአዘጋጁ (የMeda ክፍያ ${fee})`,
  dueOn: (date: string) => `የሚከፈልበት ${date}`,
  release: "ልቀቅ",
  releaseLabel: (title: string) => `የ${title} ክፍያን ልቀቅ`,
  stop: "አቁም",
  stopLabel: (title: string) => `የ${title} ክፍያን አቁም`,
  notices: {
    released: "ክፍያው ተለቋል። በሚቀጥለው የክፍያ ዙር ይላካል።",
    stopped: "ክፍያው ቆሟል። የእንግዶቹ ክፍያዎች አሁን በተመላሽ ዝርዝሩ ላይ ናቸው።",
    "not-in-review": "ሌላ ሰው ስለዚያ ክፍያ አስቀድሞ ወስኗል።",
  },
  empty: "የሚጣራ ነገር የለም። ጥቂት ትኬቶች ሲቃኙ ወይም አዘጋጁ ሲታገድ ክፍያዎች እዚህ ይመጣሉ።",
  error: {
    title: "ክፍያዎቹ አልተጫኑም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፣ ተነግሮናል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
};

export const ADMIN_PAYOUTS_COPY = defineCopies(en, am);

import { defineCopies } from "@/lib/i18n/copy";
import type { RefundNotice } from "@/lib/payments/rules";

/** Words on the admin refunds page (issue #58). */
const en = {
  metaTitle: "Refunds owed · Meda",
  title: "Refunds owed",
  intro: "Payments Meda has to give back: the spots were gone when the money arrived, or the booking or event was cancelled. Oldest first.",
  loading: "Loading refunds",
  listLabel: "Refunds owed",
  guest: "Guest",
  event: "Event",
  amount: "Amount",
  paidOn: "Paid",
  chapaReference: "Chapa reference",
  txRef: "Meda reference",
  unknownGuest: "Deleted account",
  unknownEvent: "Deleted event",
  noReference: "Not given",
  waiting: (since: string) => `Sent to Chapa ${since}. Waiting for Chapa to finish.`,
  refundWithChapa: "Refund with Chapa",
  checkWithChapa: "Check with Chapa",
  markRefunded: "Mark refunded",
  markRefundedHint: "Use Mark refunded after refunding it yourself in Chapa's dashboard.",
  notices: {
    sent: "Chapa is refunding it. Check back later to confirm it's done.",
    refunded: "Marked refunded.",
    waiting: "Chapa hasn't finished that refund yet.",
    "owed-again": "Chapa reversed that refund, so the money is owed again.",
    "not-owed": "That payment isn't owed any more. Someone may have refunded it already.",
    "no-reference": "Chapa never gave us its reference for that payment, so refund it in Chapa's dashboard and mark it refunded.",
    "chapa-refused": "Chapa refused that refund. We've been told; try again, or refund it in Chapa's dashboard.",
    "payments-off": "Chapa isn't set up here, so refund it in Chapa's dashboard and mark it refunded.",
  } satisfies Record<RefundNotice, string>,
  empty: {
    title: "Nothing owed",
    body: "When Meda owes someone their money back, it shows up here.",
  },
  pastEnd: {
    title: (page: number) => `Nothing on page ${page}`,
    firstPage: "Back to the first page",
  },
  error: {
    title: "Refunds didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;

/** The same words in Amharic. A draft for a native speaker to check. */
export const ADMIN_REFUNDS_COPY = defineCopies(en, {
  metaTitle: "የሚመለሱ ክፍያዎች · Meda",
  title: "የሚመለሱ ክፍያዎች",
  intro: "Meda መመለስ ያለበት ክፍያዎች፦ ገንዘቡ ሲደርስ ቦታዎቹ አልቀው ነበር፣ ወይም ቦታ ማስያዣው ወይም ዝግጅቱ ተሰርዟል። ከቀደመው ጀምሮ።",
  loading: "የሚመለሱ ክፍያዎች እየተጫኑ ነው",
  listLabel: "የሚመለሱ ክፍያዎች",
  guest: "እንግዳ",
  event: "ዝግጅት",
  amount: "መጠን",
  paidOn: "የተከፈለው",
  chapaReference: "የቻፓ መለያ",
  txRef: "የMeda መለያ",
  unknownGuest: "የተሰረዘ መለያ",
  unknownEvent: "የተሰረዘ ዝግጅት",
  noReference: "አልተሰጠም",
  waiting: (since: string) => `${since} ወደ ቻፓ ተልኳል። ቻፓ እስኪጨርስ በመጠበቅ ላይ።`,
  refundWithChapa: "በቻፓ መልስ",
  checkWithChapa: "ቻፓን ጠይቅ",
  markRefunded: "እንደተመለሰ ምልክት አድርግ",
  markRefundedHint: "በቻፓ ዳሽቦርድ ራስዎ ከመለሱ በኋላ እንደተመለሰ ምልክት ያድርጉ።",
  notices: {
    sent: "ቻፓ እየመለሰው ነው። መጠናቀቁን ለማረጋገጥ በኋላ ይመልከቱ።",
    refunded: "እንደተመለሰ ምልክት ተደርጓል።",
    waiting: "ቻፓ ያንን ተመላሽ ገና አልጨረሰም።",
    "owed-again": "ቻፓ ተመላሹን ቀልብሶታል፤ ስለዚህ ገንዘቡ እንደገና መመለስ አለበት።",
    "not-owed": "ያ ክፍያ ከእንግዲህ የሚመለስ አይደለም። ሌላ ሰው ቀድሞ መልሶት ሊሆን ይችላል።",
    "no-reference": "ቻፓ ለዚያ ክፍያ መለያ ቁጥሩን አልሰጠንም፤ ስለዚህ በቻፓ ዳሽቦርድ መልሰው እንደተመለሰ ምልክት ያድርጉ።",
    "chapa-refused": "ቻፓ ያንን ተመላሽ አልተቀበለም። ተነግሮናል፤ እንደገና ይሞክሩ ወይም በቻፓ ዳሽቦርድ ይመልሱት።",
    "payments-off": "ቻፓ እዚህ አልተዘጋጀም፤ በቻፓ ዳሽቦርድ መልሰው እንደተመለሰ ምልክት ያድርጉ።",
  },
  empty: {
    title: "የሚመለስ ክፍያ የለም",
    body: "Meda ለአንድ ሰው ገንዘብ መመለስ ሲኖርበት እዚህ ይታያል።",
  },
  pastEnd: {
    title: (page: number) => `በገጽ ${page} ምንም የለም`,
    firstPage: "ወደ መጀመሪያው ገጽ ተመለስ",
  },
  error: {
    title: "የሚመለሱ ክፍያዎች አልተጫኑም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፤ ተነግሮናል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ሞክር",
  },
});

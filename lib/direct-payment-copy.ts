import { defineCopies } from "@/lib/i18n/copy";
import type { DirectPaymentMethod, DirectPaymentRefusal } from "@/lib/payments/direct-rules";

/** Words for money guests pay a partner directly (MED-35). */
const en = {
  toPay: (amount: string) => `${amount} to pay`,
  paid: (amount: string, method: DirectPaymentMethod) => ({ cash: `Paid ${amount} in cash.`, bank_transfer: `Paid ${amount} by bank transfer.`, mobile_money: `Paid ${amount} by mobile money.` })[method],
  stillToPay: (amount: string) => `${amount} still to pay.`,
  gaveBack: "If you give it back, undo this.",
  markPaid: "Mark as paid",
  markPaidFor: (name: string) => `Mark ${name} as paid`,
  amount: "Amount (ETB)",
  method: "Paid by",
  methods: { cash: "Cash", bank_transfer: "Bank transfer", mobile_money: "Mobile money" } satisfies Record<DirectPaymentMethod, string>,
  save: "Save payment",
  saving: "Saving…",
  undo: "Undo payment",
  undoFor: (name: string) => `Undo ${name}'s payment`,
  undoing: "Undoing…",
  invalid: "Enter an amount in ETB, like 150 or 150.50, and how they paid.",
  refusals: {
    "no-booking": "This booking is cancelled, so it can't be marked as paid.",
    "nothing-due": "There's nothing to pay you for this booking.",
    "already-paid": "This booking already has a payment. Undo it first to change it.",
    "too-much": "That's more than this booking costs.",
    "already-undone": "This payment was already undone.",
    "not-yours": "You no longer run this event.",
  } satisfies Record<DirectPaymentRefusal | "already-undone" | "not-yours", string>,
  totals: {
    title: "Paid to you directly",
    received: "Received",
    toPay: "Still to pay",
    none: "Nothing",
    note: "This is what your team recorded. Meda doesn't hold, send or refund this money.",
  },
  cancelBody: "Everyone booked is told and their bookings are cancelled. This can't be undone.",
  cancelGiveBack: "Some guests paid you directly. Meda can't refund them, so give their money back yourself.",
};

/** The Amharic is a draft for a native speaker to check. */
export const DIRECT_PAYMENT_COPY = defineCopies(en, {
  toPay: (amount) => `${amount} ይቀራል`,
  paid: (amount, method) => ({ cash: `${amount} በጥሬ ገንዘብ ተከፍሏል።`, bank_transfer: `${amount} በባንክ ተከፍሏል።`, mobile_money: `${amount} በሞባይል ገንዘብ ተከፍሏል።` })[method],
  stillToPay: (amount) => `${amount} ገና አልተከፈለም።`,
  gaveBack: "ገንዘቡን ከመለሱ ይህን ይቀልብሱ።",
  markPaid: "ተከፍሏል ብለው ይመዝግቡ",
  markPaidFor: (name) => `${name} እንደከፈሉ ይመዝግቡ`,
  amount: "መጠን (ብር)",
  method: "የተከፈለበት መንገድ",
  methods: { cash: "ጥሬ ገንዘብ", bank_transfer: "የባንክ ዝውውር", mobile_money: "የሞባይል ገንዘብ" },
  save: "ክፍያውን አስቀምጥ",
  saving: "በማስቀመጥ ላይ…",
  undo: "ክፍያውን ቀልብስ",
  undoFor: (name) => `የ${name}ን ክፍያ ይቀልብሱ`,
  undoing: "በመቀልበስ ላይ…",
  invalid: "እንደ 150 ወይም 150.50 ያለ መጠን በብር ያስገቡ፤ እንዴት እንደከፈሉም ይምረጡ።",
  refusals: {
    "no-booking": "ይህ ቦታ ስለተሰረዘ እንደተከፈለ ሊመዘገብ አይችልም።",
    "nothing-due": "ለዚህ ቦታ ለእርስዎ የሚከፈል ነገር የለም።",
    "already-paid": "ለዚህ ቦታ ክፍያ አስቀድሞ ተመዝግቧል። ለመቀየር መጀመሪያ ይቀልብሱት።",
    "too-much": "ይህ ከቦታው ዋጋ ይበልጣል።",
    "already-undone": "ይህ ክፍያ አስቀድሞ ተቀልብሷል።",
    "not-yours": "ከእንግዲህ ይህን ዝግጅት አያስተዳድሩም።",
  },
  totals: {
    title: "በቀጥታ ለእርስዎ የተከፈለ",
    received: "የተቀበሉት",
    toPay: "ገና ያልተከፈለ",
    none: "ምንም",
    note: "ይህ ቡድንዎ የመዘገበው ነው። Meda ይህን ገንዘብ አይዝም፣ አይልክም፣ አይመልስምም።",
  },
  cancelBody: "ቦታ የያዙ ሁሉ ይነገራቸዋል፤ የያዙት ቦታም ይሰረዛል። ይህ ሊመለስ አይችልም።",
  cancelGiveBack: "አንዳንድ እንግዶች በቀጥታ ለእርስዎ ከፍለዋል። Meda ሊመልስላቸው ስለማይችል ገንዘባቸውን እርስዎ ይመልሱ።",
});

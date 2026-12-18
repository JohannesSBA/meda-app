import { defineCopies } from "@/lib/i18n/copy";
/** Words on the page Chapa returns to, in one place so they can be translated later. */
const payment_return_copy_en = {
  metaTitle: "Your payment · Meda",
  checking: "Checking your payment with Chapa",
  paid: { title: "Payment received", body: "Your spots are confirmed. We've emailed you a receipt." },
  refund_due: {
    title: "Payment received, but the spots are gone",
    body: "Your hold ended before the payment arrived and the event filled up. We'll refund you; the Meda team has been told.",
  },
  pending: { title: "Chapa is still processing your payment", body: "This can take a minute. Check again shortly.", retry: "Check again" },
  failed: { title: "Your payment didn't go through", body: "Nothing was charged for these spots. Open the event to try again while your hold lasts." },
  unknown: { title: "We couldn't find that payment", body: "The link may be wrong. Your events show what you've booked." },
  error: {
    title: "We couldn't check your payment",
    body: "Chapa didn't answer us just now. If you paid, your spots are safe: we'll confirm them as soon as Chapa does. Try again in a moment.",
    retry: "Try again",
  },
  toEvent: "Open the event",
  yourEvents: "See your events",
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const PAYMENT_RETURN_COPY = defineCopies(payment_return_copy_en, {
  metaTitle: "ክፍያዎ · Meda",
  checking: "ክፍያዎን ከቻፓ ጋር በማረጋገጥ ላይ",
  paid: { title: "ክፍያው ደርሷል", body: "ቦታዎችዎ ተረጋግጠዋል። ደረሰኝ በኢሜይል ልከንልዎታል።" },
  refund_due: {
    title: "ክፍያው ደርሷል፤ ነገር ግን ቦታዎቹ አልቀዋል",
    body: "ክፍያው ከመድረሱ በፊት የመያዣ ጊዜዎ አልቋል፤ ዝግጅቱም ሞልቷል። ገንዘብዎን እንመልሳለን፤ የMeda ቡድን ተነግሮታል።",
  },
  pending: { title: "ቻፓ ክፍያዎን አሁንም እያስኬደ ነው", body: "ይህ አንድ ደቂቃ ሊወስድ ይችላል። ትንሽ ቆይተው እንደገና ያረጋግጡ።", retry: "እንደገና አረጋግጥ" },
  failed: { title: "ክፍያዎ አልተሳካም", body: "ለእነዚህ ቦታዎች ምንም አልተከፈለም። የመያዣ ጊዜዎ እስካለ ድረስ እንደገና ለመሞከር ዝግጅቱን ይክፈቱ።" },
  unknown: { title: "ያንን ክፍያ ማግኘት አልቻልንም", body: "ሊንኩ ትክክል ላይሆን ይችላል። የያዟቸውን በዝግጅቶችዎ ውስጥ ያገኛሉ።" },
  error: {
    title: "ክፍያዎን ማረጋገጥ አልቻልንም",
    body: "ቻፓ አሁን ምላሽ አልሰጠንም። ከከፈሉ ቦታዎችዎ ደህና ናቸው፤ ቻፓ እንዳረጋገጠ እናረጋግጣቸዋለን። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
  toEvent: "ዝግጅቱን ክፈት",
  yourEvents: "ዝግጅቶችዎን ይመልከቱ",
});

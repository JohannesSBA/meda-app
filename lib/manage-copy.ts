import type { EditRefusal } from "@/lib/events/manage-rules";
import { formatShortDate, formatTime } from "@/lib/format";
import { defineCopies } from "@/lib/i18n/copy";
import type { Locale } from "@/lib/i18n/locales";
import type { HostPayoutStage } from "@/lib/payouts/release";

/** A day and time in Addis Ababa, as the payout lines say it. */
function dayAndTime(date: Date, locale: Locale): string {
  const iso = date.toISOString();
  return `${formatShortDate(iso, locale)}, ${formatTime(iso, locale)}`;
}

/** Words on the host's manage screen (issue #32), in one place so they can be translated later. */
const manage_copy_en = {
  metaTitle: "Manage event",
  loading: "Loading your event",
  title: "Manage event",
  back: "Back to the event",
  share: {
    title: "Share this event",
    label: "Event link",
    copy: "Copy link",
    copied: "Copied",
    private: "This event is private, so only your team and guests who already booked can open it. To share it, change who can see it under Details.",
    link: "Anyone with this link can open and book the event. Meda doesn't list it.",
    public: "Anyone can find this event on Meda, or open it with this link.",
  },
  editTitle: "Details",
  editNote: "Guests are notified and emailed when you change the time or the place.",
  save: { idle: "Save changes", pending: "Saving…" },
  saved: "Saved.",
  refusals: {
    started: "This event has started, so it can't change any more.",
    cancelled: "This event is cancelled.",
    "not-host": "Only the host can change this event.",
  } satisfies Record<EditRefusal | "not-host", string>,
  attendeesTitle: "Who's coming",
  attendeesEmpty: "Nobody has booked yet.",
  attendeesCount: (spots: number, capacity: number) => `${spots} of ${capacity} spots taken`,
  unknownName: "Guest without a name",
  status: { confirmed: "Confirmed", pending: "Waiting for payment", cancelled: "Cancelled" },
  paid: "Paid",
  checkedIn: "Checked in",
  checkIn: "Check people in",
  earnings: {
    title: "Money",
    paid: "Paid by guests",
    fee: "Meda's fee",
    yours: "Your share",
    refunds: "Owed back to guests",
    refunded: "Refunded to guests",
    payout: (stage: HostPayoutStage, amount: string, locale: Locale) => {
      switch (stage.kind) {
        case "held":
          return `Meda is holding ${amount} of your share and sends it to your bank account from ${dayAndTime(stage.dueAt, locale)}, once the event has shown it took place.`;
        case "review":
          return `Meda is holding ${amount} of your share while it checks the event, because few tickets were scanned at the door. It's paid out once that's done.`;
        case "due":
          return `Your share of ${amount} is on its way to your bank account.`;
        case "paid":
          return `Meda sent your share to your bank account on ${formatShortDate(stage.paidAt.toISOString(), locale)}.`;
        case "cancelled":
          return "The event was cancelled, so the money Meda held goes back to your guests.";
      }
    },
    noAccount: "Add a bank account so Meda knows where to send your share.",
    addAccount: "Add a bank account",
  },
  messageTitle: "Message everyone booked",
  messageLabel: "Message",
  messageHint: (max: number) => `Everyone holding spots gets it by email and in Meda, and sees it on the event page. Up to ${max} characters.`,
  send: "Send message",
  sending: "Sending…",
  sent: (count: number) => (count === 1 ? "Sent to 1 person." : `Sent to ${count} people.`),
  messageEmpty: (max: number) => `Write a message of up to ${max} characters.`,
  cancelTitle: "Cancel this event",
  cancelBody: "Everyone booked is told and their bookings are cancelled. People who paid will be refunded. This can't be undone.",
  cancelConfirm: "I understand: cancel the event for everyone",
  cancelConfirmMissing: "Tick the box to show you mean it. Nothing was cancelled.",
  cancelButton: "Cancel event",
  cancelling: "Cancelling…",
  cancelledNotice: "This event is cancelled. Guests have been told.",
  manage: "Manage event",
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const MANAGE_COPY = defineCopies(manage_copy_en, {
  metaTitle: "ዝግጅቱን ያስተዳድሩ",
  loading: "ዝግጅትዎ እየተጫነ ነው",
  title: "ዝግጅቱን ያስተዳድሩ",
  back: "ወደ ዝግጅቱ ይመለሱ",
  share: {
    title: "ይህን ዝግጅት ያጋሩ",
    label: "የዝግጅቱ ሊንክ",
    copy: "ሊንኩን ቅዳ",
    copied: "ተቀድቷል",
    private: "ይህ ዝግጅት የግል ስለሆነ መክፈት የሚችሉት ቡድንዎና አስቀድመው ቦታ የያዙ እንግዶች ብቻ ናቸው። ለማጋራት በ«ዝርዝሮች» ስር ማን ማየት እንደሚችል ይቀይሩ።",
    link: "ይህ ሊንክ ያለው ማንኛውም ሰው ዝግጅቱን ከፍቶ ቦታ መያዝ ይችላል። Meda በዝርዝሩ ላይ አያሳየውም።",
    public: "ማንኛውም ሰው ይህን ዝግጅት በMeda ላይ ማግኘት ወይም በዚህ ሊንክ መክፈት ይችላል።",
  },
  editTitle: "ዝርዝሮች",
  editNote: "ሰዓቱን ወይም ቦታውን ሲቀይሩ ተሳታፊዎች ይነገራቸዋል፤ ኢሜይልም ይላክላቸዋል።",
  save: { idle: "ለውጦቹን አስቀምጥ", pending: "በማስቀመጥ ላይ…" },
  saved: "ተቀምጧል።",
  refusals: {
    started: "ይህ ዝግጅት ጀምሯል፤ ከእንግዲህ ሊቀየር አይችልም።",
    cancelled: "ይህ ዝግጅት ተሰርዟል።",
    "not-host": "ይህን ዝግጅት መቀየር የሚችለው አዘጋጁ ብቻ ነው።",
  },
  attendeesTitle: "የሚመጡት",
  attendeesEmpty: "እስካሁን ማንም ቦታ አልያዘም።",
  attendeesCount: (spots: number, capacity: number) => `ከ${capacity} ቦታዎች ${spots} ተይዘዋል`,
  unknownName: "ስም የሌለው ተሳታፊ",
  status: { confirmed: "ተረጋግጧል", pending: "ክፍያ በመጠባበቅ ላይ", cancelled: "ተሰርዟል" },
  paid: "ተከፍሏል",
  checkedIn: "ገብቷል",
  checkIn: "ተሳታፊዎችን ያስገቡ",
  earnings: {
    title: "ገንዘብ",
    paid: "እንግዶች የከፈሉት",
    fee: "የMeda ክፍያ",
    yours: "የእርስዎ ድርሻ",
    refunds: "ለእንግዶች የሚመለስ",
    refunded: "ለእንግዶች የተመለሰ",
    payout: (stage: HostPayoutStage, amount: string, locale: Locale) => {
      switch (stage.kind) {
        case "held":
          return `Meda ከድርሻዎ ${amount} ይዞልዎታል፤ ዝግጅቱ መካሄዱ ከታየ በኋላ ከ${dayAndTime(stage.dueAt, locale)} ጀምሮ ወደ ባንክ ሂሳብዎ ይልካል።`;
        case "review":
          return `በበሩ ላይ የተቃኙ ትኬቶች ጥቂት ስለሆኑ Meda ዝግጅቱን እስኪያጣራ ድረስ ከድርሻዎ ${amount} ይዞልዎታል። ሲጠናቀቅ ይከፈላል።`;
        case "due":
          return `የ${amount} ድርሻዎ ወደ ባንክ ሂሳብዎ በመላክ ላይ ነው።`;
        case "paid":
          return `Meda ድርሻዎን በ${formatShortDate(stage.paidAt.toISOString(), locale)} ወደ ባንክ ሂሳብዎ ልኳል።`;
        case "cancelled":
          return "ዝግጅቱ ስለተሰረዘ Meda የያዘው ገንዘብ ለእንግዶችዎ ይመለሳል።";
      }
    },
    noAccount: "Meda ድርሻዎን የት እንደሚልክ እንዲያውቅ የባንክ ሂሳብ ያክሉ።",
    addAccount: "የባንክ ሂሳብ ያክሉ",
  },
  messageTitle: "ቦታ ለያዙ ሁሉ መልእክት ይላኩ",
  messageLabel: "መልእክት",
  messageHint: (max: number) => `ቦታ ለያዙ ሁሉ በኢሜይል እና በMeda ይደርሳቸዋል፤ በዝግጅቱ ገጽም ያዩታል። እስከ ${max} ቁምፊዎች።`,
  send: "መልእክት ላክ",
  sending: "በመላክ ላይ…",
  sent: (count: number) => (count === 1 ? "ለ1 ሰው ተልኳል።" : `ለ${count} ሰዎች ተልኳል።`),
  messageEmpty: (max: number) => `እስከ ${max} ቁምፊዎች ያለው መልእክት ይጻፉ።`,
  cancelTitle: "ይህን ዝግጅት ይሰርዙ",
  cancelBody: "ቦታ የያዙ ሁሉ ይነገራቸዋል፤ ቦታ ማስያዣዎቻቸውም ይሰረዛሉ። የከፈሉ ሰዎች ገንዘባቸው ይመለስላቸዋል። ይህ መልሶ ሊቀለበስ አይችልም።",
  cancelConfirm: "ተረድቻለሁ፦ ዝግጅቱን ለሁሉም ሰርዝ",
  cancelConfirmMissing: "እንደሚፈልጉት ለማሳየት ሳጥኑን ምልክት ያድርጉ። ምንም አልተሰረዘም።",
  cancelButton: "ዝግጅቱን ሰርዝ",
  cancelling: "በመሰረዝ ላይ…",
  cancelledNotice: "ይህ ዝግጅት ተሰርዟል። ተሳታፊዎች ተነግሯቸዋል።",
  manage: "ዝግጅቱን ያስተዳድሩ",
});

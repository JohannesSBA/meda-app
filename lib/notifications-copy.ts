import type { NotificationKind } from "@/lib/notifications/kinds";
import { defineCopies } from "@/lib/i18n/copy";

/** Words on the notifications page and the header's bell, in one place so they can be translated later. */
const en = {
  metaTitle: "Notifications · Meda",
  title: "Notifications",
  intro: "Bookings, payments and changes to your events.",
  loading: "Loading your notifications",
  listLabel: "Your notifications",
  kinds: {
    booking_confirmed: "Your booking is confirmed",
    payment_received: "Someone paid for spots at your event",
    event_changed: "The time or place changed",
    event_cancelled: "This event was cancelled",
    group_game: "Your group scheduled an event",
    host_message: "The host sent everyone a message",
    hold_expired: "Your hold ended before you paid",
    sales_paused: "Guests reported your event, so sales are paused while Meda looks into it",
    sales_resumed: "Meda looked into the reports on your event: sales are open again",
    event_in_review: "Meda is checking your event before it goes live",
    event_review_cleared: "Meda checked your event: it's live and taking bookings",
  } satisfies Record<NotificationKind, string>,
  unread: "New",
  sentAt: (when: string) => `Sent ${when}`,
  markRead: "Mark as read",
  markReadLabel: (what: string) => `Mark “${what}” as read`,
  markAllRead: "Mark all as read",
  bellLabel: (unread: number) =>
    unread === 0 ? "Notifications" : `Notifications, ${unread > 99 ? "more than 99" : unread} unread`,
  bellCount: (unread: number) => (unread > 9 ? "9+" : String(unread)),
  empty: {
    title: "Nothing new",
    body: "When a booking is confirmed, someone pays for your event, or an event you booked changes, you'll hear about it here.",
  },
  pastEnd: {
    title: (page: number) => `Nothing on page ${page}`,
    body: "Your list is shorter than that now.",
    firstPage: "Back to the first page",
  },
  error: {
    title: "Your notifications didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const NOTIFICATIONS_COPY = defineCopies(en, {
  metaTitle: "ማሳወቂያዎች · Meda",
  title: "ማሳወቂያዎች",
  intro: "ቦታ ማስያዣዎች፣ ክፍያዎች እና በዝግጅቶችዎ ላይ የተደረጉ ለውጦች።",
  loading: "ማሳወቂያዎችዎ እየተጫኑ ነው",
  listLabel: "ማሳወቂያዎችዎ",
  kinds: {
    booking_confirmed: "ቦታ ማስያዣዎ ተረጋግጧል",
    payment_received: "አንድ ሰው በዝግጅትዎ ቦታ ከፍሏል",
    event_changed: "ሰዓቱ ወይም ቦታው ተቀይሯል",
    event_cancelled: "ይህ ዝግጅት ተሰርዟል",
    group_game: "ቡድንዎ ዝግጅት አዘጋጅቷል",
    host_message: "አዘጋጁ ለሁሉም መልዕክት ልኳል",
    hold_expired: "ከመክፈልዎ በፊት የመያዣ ጊዜዎ አልቋል",
    sales_paused: "እንግዶች ዝግጅትዎን ሪፖርት አድርገዋል፤ Meda እስኪያጣራ ድረስ ሽያጩ ቆሟል",
    sales_resumed: "Meda ስለ ዝግጅትዎ የቀረቡትን ሪፖርቶች አጣርቷል፤ ሽያጩ እንደገና ተከፍቷል",
    event_in_review: "Meda ዝግጅትዎን ይፋ ከማድረጉ በፊት እያጣራ ነው",
    event_review_cleared: "Meda ዝግጅትዎን አጣርቷል፤ አሁን ይፋ ነው፣ ቦታም ማስያዝ ይቻላል",
  },
  unread: "አዲስ",
  sentAt: (when: string) => `የተላከው ${when}`,
  markRead: "እንደተነበበ ምልክት አድርግ",
  markReadLabel: (what: string) => `“${what}”ን እንደተነበበ ምልክት አድርግ`,
  markAllRead: "ሁሉንም እንደተነበቡ ምልክት አድርግ",
  bellLabel: (unread: number) =>
    unread === 0 ? "ማሳወቂያዎች" : `ማሳወቂያዎች፣ ${unread > 99 ? "ከ99 በላይ" : unread} ያልተነበቡ`,
  bellCount: (unread: number) => (unread > 9 ? "9+" : String(unread)),
  empty: {
    title: "አዲስ ነገር የለም",
    body: "ቦታ ማስያዣ ሲረጋገጥ፣ አንድ ሰው ለዝግጅትዎ ሲከፍል ወይም የያዙት ዝግጅት ሲቀየር እዚህ ያገኙታል።",
  },
  pastEnd: {
    title: (page: number) => `በገጽ ${page} ላይ ምንም የለም`,
    body: "ዝርዝርዎ አሁን ከዚያ ያነሰ ነው።",
    firstPage: "ወደ መጀመሪያው ገጽ ይመለሱ",
  },
  error: {
    title: "ማሳወቂያዎችዎ አልተጫኑም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፤ ለቡድናችን ተነግሯል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
});

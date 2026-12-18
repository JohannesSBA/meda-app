import type { NotificationKind } from "@/lib/notifications/kinds";

/** Words on the notifications page and the header's bell, in one place so they can be translated later. */
export const NOTIFICATIONS_COPY = {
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

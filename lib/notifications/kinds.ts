/**
 * What can notify someone, each about one event:
 * - `booking_confirmed`: their booking is confirmed (free event, or payment verified).
 * - `payment_received`: the host's view of a paid booking: someone paid for spots.
 * - `event_changed`: the time or place of an event they booked changed.
 * - `event_cancelled`: an event they booked was cancelled.
 * - `group_game`: a group they belong to scheduled a game.
 * - `host_message`: the host of an event they booked sent everyone a message (issue #60).
 * - `hold_expired`: their spots were held while they paid, and the hold ended unpaid (issue #64).
 * - `sales_paused`: the host's view: guests reported their event, so sales stopped until an admin looks (issue #85).
 * - `sales_resumed`: the host's view: an admin dismissed the reports and sales are open again.
 * - `event_in_review`: the host's view: a red flag sent their paid event to Meda before it goes live (issue #86).
 * - `event_review_cleared`: the host's view: an admin checked it and the event is live.
 * Kept apart from the schema so client components can use the list without loading Drizzle.
 */
export const NOTIFICATION_KINDS = ["booking_confirmed", "payment_received", "event_changed", "event_cancelled", "group_game", "host_message", "hold_expired", "sales_paused", "sales_resumed", "event_in_review", "event_review_cleared"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

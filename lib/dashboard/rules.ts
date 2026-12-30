import type { MyEvent } from "@/lib/events/rules";
import { managePath, ticketPath, eventPath } from "@/lib/routes";

/** How many of the person's own events the dashboard shows: the next one, and three after it. */
export const NEXT_UP_LIMIT = 4;
/** How many bookable events "Happening soon" shows before linking to the full list. */
export const HAPPENING_SOON_LIMIT = 6;
/** How many groups the shortcuts list by name. */
export const GROUP_SHORTCUT_LIMIT = 3;

/**
 * The person's next events: upcoming and not cancelled, soonest first (the order listMyEvents
 * already returns), at most NEXT_UP_LIMIT.
 */
export function pickNextUp(items: readonly MyEvent[]): MyEvent[] {
  return items.filter((item) => !item.isFinished && item.event.cancelledAt === null).slice(0, NEXT_UP_LIMIT);
}

/**
 * Where a "Next up" row leads: hosts go to their manage page, guests with confirmed spots to their
 * ticket, and guests still waiting on payment to the event page, where they can pay.
 */
export function nextUpHref(item: MyEvent): string {
  if (item.role.kind === "hosting") return managePath(item.event.id);
  if (item.role.status === "confirmed") return ticketPath(item.role.bookingId);
  return eventPath(item.event.id);
}

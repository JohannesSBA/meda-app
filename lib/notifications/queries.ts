import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { events, notifications, type EventRow } from "@/lib/db/schema";
import type { NotificationKind } from "@/lib/notifications/kinds";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

/** One notification with the event it's about, for the notifications page. */
export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  createdAt: Date;
  readAt: Date | null;
  event: Pick<EventRow, "id" | "title" | "startsAt" | "venue" | "area">;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUser(userId: string, operation: string): void {
  if (!userId) throw new Error(`${operation} needs the signed-in person's id`);
}

/**
 * Tells `userId` that something happened to an event. Booking, payment and event-editing
 * flows call this; none exist yet, so nothing calls it in the app today.
 */
export async function notify(
  db: Database,
  { userId, kind, eventId }: { userId: string; kind: NotificationKind; eventId: string },
): Promise<string> {
  requireUser(userId, "notify");
  const [row] = await db.insert(notifications).values({ userId, kind, eventId }).returning({ id: notifications.id });
  return row.id;
}

/** The person's notifications, newest first, a page at a time. */
export async function listNotifications(
  db: Database,
  { userId, page }: { userId: string; page: number },
): Promise<Page<NotificationItem>> {
  requireUser(userId, "listNotifications");
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      createdAt: notifications.createdAt,
      readAt: notifications.readAt,
      event: { id: events.id, title: events.title, startsAt: events.startsAt, venue: events.venue, area: events.area },
    })
    .from(notifications)
    .innerJoin(events, eq(events.id, notifications.eventId))
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}

/** How many of the person's notifications are still unread, for the header's bell. */
export async function countUnread(db: Database, userId: string): Promise<number> {
  requireUser(userId, "countUnread");
  const [row] = await db
    .select({ unread: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return row.unread;
}

/**
 * Marks notifications read: the given ids, or every unread one when `ids` is omitted.
 * Only the person's own notifications change, whatever ids are passed. Returns how many changed.
 */
export async function markRead(
  db: Database,
  { userId, ids, now }: { userId: string; ids?: readonly string[]; now: Date },
): Promise<number> {
  requireUser(userId, "markRead");
  // Ids come from a form, so anything that isn't a UUID is ignored rather than sent to Postgres.
  const wanted = ids?.filter((id) => UUID.test(id));
  if (wanted && wanted.length === 0) return 0;
  const changed = await db
    .update(notifications)
    .set({ readAt: now })
    .where(
      and(
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
        wanted ? inArray(notifications.id, wanted) : undefined,
      ),
    )
    .returning({ id: notifications.id });
  return changed.length;
}

import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { isUuid } from "@/lib/uuid";
import { events, notifications, users, type EventRow } from "@/lib/db/schema";
import { canOpenEventSql } from "@/lib/events/queries";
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


function requireUser(userId: string, operation: string): void {
  if (!userId) throw new Error(`${operation} needs the signed-in person's id`);
}

/**
 * Tells `userId` that something happened to an event. Returns null when they have no account any
 * more: an event outlives its host's account, and guests must still be able to pay for it.
 */
export async function notify(
  db: Database,
  { userId, kind, eventId }: { userId: string; kind: NotificationKind; eventId: string },
): Promise<string | null> {
  requireUser(userId, "notify");
  // The lock keeps the account from being deleted between finding it and writing the notification.
  const [account] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("key share");
  if (!account) return null;
  const [row] = await db.insert(notifications).values({ userId, kind, eventId }).returning({ id: notifications.id });
  return row.id;
}

/**
 * The person's notifications, newest first, a page at a time. Ones about a private event they can no
 * longer open are left out (MED-19), because each shows the event as it is now.
 */
export async function listNotifications(
  db: Database,
  { userId, page, now }: { userId: string; page: number; now: Date },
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
    .where(and(eq(notifications.userId, userId), canOpenEventSql(userId, now)))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}

/** How many of the notifications `listNotifications` shows are still unread, for the header's bell. */
export async function countUnread(db: Database, { userId, now }: { userId: string; now: Date }): Promise<number> {
  requireUser(userId, "countUnread");
  const [row] = await db
    .select({ unread: count() })
    .from(notifications)
    .innerJoin(events, eq(events.id, notifications.eventId))
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt), canOpenEventSql(userId, now)));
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
  const wanted = ids?.filter((id) => isUuid(id));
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

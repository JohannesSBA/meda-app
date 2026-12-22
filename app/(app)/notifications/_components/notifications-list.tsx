import Link from "next/link";
import { redirect } from "next/navigation";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/app/(app)/notifications/actions";
import { ActionButton } from "@/components/ui/action-button";
import { Pager } from "@/components/ui/pager";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { ADDIS_ABABA_ZONE_LABEL, formatShortDate, formatTime } from "@/lib/format";
import { NOTIFICATIONS_COPY } from "@/lib/notifications-copy";
import { listNotifications, type NotificationItem } from "@/lib/notifications/queries";
import { parsePage } from "@/lib/pagination";
import { eventPath, SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";

type NotificationsCopy = (typeof NOTIFICATIONS_COPY)[Locale];

const LINK =
  "justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** Where the list and its events live: the partner workspace has its own (MED-18). */
type NotificationPaths = { list: string; event: (eventId: string) => string };
const REGULAR_PATHS: NotificationPaths = { list: SIGNED_IN_ROUTES.notifications, event: eventPath };

/** The list query, with any database failure reported along with whose list and which page. */
const findNotifications = withErrorReporting(
  (_db: Parameters<typeof listNotifications>[0], { userId, page }: Parameters<typeof listNotifications>[1]) => ({
    operation: "notifications.list",
    userId,
    details: { page },
  }),
  listNotifications,
);

function when(date: Date, locale: Locale): string {
  const iso = date.toISOString();
  return `${formatShortDate(iso, locale)}, ${formatTime(iso, locale)} ${ADDIS_ABABA_ZONE_LABEL}`;
}

function Notification({ item, copy, locale, href }: { item: NotificationItem; copy: NotificationsCopy; locale: Locale; href: string }) {
  const isUnread = item.readAt === null;
  const message = copy.kinds[item.kind];
  return (
    <article className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[1fr_auto] md:items-center md:px-2">
      <div className="grid min-w-0 gap-0.5">
        <h3 className={`flex flex-wrap items-baseline gap-x-2 text-lg leading-snug ${isUnread ? "font-semibold" : "font-medium text-muted"}`}>
          {isUnread ? (
            <span className="rounded-full bg-clay px-2 py-0.5 text-sm font-semibold text-on-clay">{copy.unread}</span>
          ) : null}
          <span>{message}</span>
        </h3>
        <p className="text-base break-words">
          <Link href={href} className={LINK}>
            {item.event.title}
          </Link>{" "}
          · {formatShortDate(item.event.startsAt.toISOString(), locale)}, {item.event.area}
        </p>
        <p className="text-sm text-muted">
          <time dateTime={item.createdAt.toISOString()}>{copy.sentAt(when(item.createdAt, locale))}</time>
        </p>
      </div>
      {isUnread ? (
        <form action={markNotificationReadAction}>
          <input type="hidden" name="id" value={item.id} />
          <button
            type="submit"
            aria-label={copy.markReadLabel(message)}
            className="-ml-3 min-h-11 rounded-lg px-3 text-base font-semibold text-clay md:ml-0 transition-colors hover:bg-clay/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            {copy.markRead}
          </button>
        </form>
      ) : null}
    </article>
  );
}

/** The signed-in person's notifications, newest first, a page at a time, with ways to mark them read. */
export async function NotificationsList({ searchParams, paths = REGULAR_PATHS }: { searchParams: PageProps<"/notifications">["searchParams"]; paths?: NotificationPaths }) {
  const hrefFor = (page: number) => (page > 1 ? `${paths.list}?page=${page}` : paths.list);
  const [params, user, locale] = await Promise.all([searchParams, getSignedInUser(), getLocale()]);
  const copy = NOTIFICATIONS_COPY[locale];
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  const page = await findNotifications(getDb(), { userId: user.id, page: parsePage(params.page), now: new Date() });

  if (page.items.length === 0) {
    const pastEnd = page.page > 1;
    return (
      <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
        <h2 className="text-xl font-semibold">{pastEnd ? copy.pastEnd.title(page.page) : copy.empty.title}</h2>
        <p className="text-base text-muted">{pastEnd ? copy.pastEnd.body : copy.empty.body}</p>
        {pastEnd ? (
          <Link href={hrefFor(1)} className={LINK}>
            {copy.pastEnd.firstPage}
          </Link>
        ) : null}
      </div>
    );
  }

  const anyUnread = page.items.some((item) => item.readAt === null);
  return (
    <section aria-label={copy.listLabel} className="grid gap-3">
      {anyUnread ? (
        <form action={markAllNotificationsReadAction} className="justify-self-end">
          <ActionButton type="submit" variant="quiet">
            {copy.markAllRead}
          </ActionButton>
        </form>
      ) : null}
      <ul className="divide-y divide-rule border-y border-rule">
        {page.items.map((item) => (
          <li key={item.id}>
            <Notification item={item} copy={copy} locale={locale} href={paths.event(item.event.id)} />
          </li>
        ))}
      </ul>
      <Pager page={page} hrefFor={hrefFor} locale={locale} />
    </section>
  );
}

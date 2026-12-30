import Link from "next/link";
import { redirect } from "next/navigation";
import { BellIcon, CheckIcon } from "@/app/(app)/_components/icons";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/app/(app)/notifications/actions";
import { actionClassName } from "@/components/ui/action-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { LONE_LINK } from "@/components/ui/link-styles";
import { Pager } from "@/components/ui/pager";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { formatShortDate, formatTime } from "@/lib/format";
import { NOTIFICATIONS_COPY } from "@/lib/notifications-copy";
import { listNotifications, type NotificationItem } from "@/lib/notifications/queries";
import { parsePage } from "@/lib/pagination";
import { eventPath, SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";

type NotificationsCopy = (typeof NOTIFICATIONS_COPY)[Locale];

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
  return `${formatShortDate(iso, locale)}, ${formatTime(iso, locale)}`;
}

function Notification({ item, copy, locale, href }: { item: NotificationItem; copy: NotificationsCopy; locale: Locale; href: string }) {
  const isUnread = item.readAt === null;
  const message = copy.kinds[item.kind];
  return (
    <li className="relative flex items-start gap-3 py-3">
      <span className={`mt-2 size-2.5 shrink-0 rounded-full ${isUnread ? "bg-ink" : ""}`}>{isUnread ? <span className="sr-only">{copy.unread}</span> : null}</span>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <h2 className={`text-base leading-snug ${isUnread ? "font-semibold" : "text-muted"}`}>{message}</h2>
        <p className="text-base leading-snug break-words">
          <Link href={href} className="font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-ink">
            {item.event.title}
          </Link>
          <span className="text-muted">
            {" "}
            · {formatShortDate(item.event.startsAt.toISOString(), locale)}, {item.event.area}
          </span>
        </p>
        <time dateTime={item.createdAt.toISOString()} className="text-sm text-muted">
          {copy.sentAt(when(item.createdAt, locale))}
        </time>
      </div>
      {isUnread ? (
        <form action={markNotificationReadAction} className="relative z-1">
          <input type="hidden" name="id" value={item.id} />
          <button
            type="submit"
            aria-label={copy.markReadLabel(message)}
            title={copy.markRead}
            className="grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-ink/8 hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
          >
            <CheckIcon />
          </button>
        </form>
      ) : null}
    </li>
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
      <EmptyState Icon={BellIcon} title={pastEnd ? copy.pastEnd.title(page.page) : copy.empty.title} body={pastEnd ? copy.pastEnd.body : copy.empty.body}>
        {pastEnd ? (
          <Link href={hrefFor(1)} className={actionClassName("quiet")}>
            {copy.pastEnd.firstPage}
          </Link>
        ) : null}
      </EmptyState>
    );
  }

  const anyUnread = page.items.some((item) => item.readAt === null);
  return (
    <section aria-label={copy.listLabel} className="grid gap-3">
      {anyUnread ? (
        <form action={markAllNotificationsReadAction} className="justify-self-end">
          <button type="submit" className={`${LONE_LINK} min-h-11`}>
            {copy.markAllRead}
          </button>
        </form>
      ) : null}
      <ul className="divide-y divide-rule">
        {page.items.map((item) => (
          <Notification key={item.id} item={item} copy={copy} locale={locale} href={paths.event(item.event.id)} />
        ))}
      </ul>
      <Pager page={page} hrefFor={hrefFor} locale={locale} />
    </section>
  );
}

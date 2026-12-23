import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EventSummary } from "@/app/(app)/_components/event-summary";
import { actionClassName } from "@/components/ui/action-styles";
import { Pager } from "@/components/ui/pager";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { MY_EVENTS_COPY } from "@/lib/my-events-copy";
import type { MyEvent } from "@/lib/events/rules";
import { listMyEvents } from "@/lib/events/queries";
import { parsePage } from "@/lib/pagination";
import { canUsePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PATH, eventPath, managePath, SIGNED_IN_ROUTES } from "@/lib/routes";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { loadCovers } from "@/lib/pictures/service";

function hrefFor(page: number): string {
  return page > 1 ? `${SIGNED_IN_ROUTES.myEvents}?page=${page}` : SIGNED_IN_ROUTES.myEvents;
}

function EventGroup({ title, items, covers, locale }: { title: string; items: MyEvent[]; covers: Map<string, string>; locale: Locale }) {
  const copy = MY_EVENTS_COPY[locale];
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="grid gap-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      <ul className="divide-y divide-rule border-y border-rule">
        {items.map((item) => (
          <li key={item.event.id}>
            <EventSummary
              event={item.event}
              note={copy.role(item.role)}
              cover={covers.get(item.event.id) ?? null}
              href={item.role.kind === "hosting" ? managePath(item.event.id) : eventPath(item.event.id)}
              locale={locale}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The list query, with any database failure reported along with whose list and which page. */
const findMyEvents = withErrorReporting(
  (_db: Parameters<typeof listMyEvents>[0], { userId, page }: Parameters<typeof listMyEvents>[1]) => ({
    operation: "my_events.list",
    userId,
    details: { page },
  }),
  listMyEvents,
);

/** The signed-in person's events, a page at a time: coming up first, then finished. */
export async function MyEventsList({ searchParams }: { searchParams: PageProps<"/my-events">["searchParams"] }) {
  const locale = await getLocale();
  const copy = MY_EVENTS_COPY[locale];
  const [params, user] = await Promise.all([searchParams, getSignedInUser()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  // Results depend on the current time: read it per request, never in a prerender.
  await io();
  const page = await findMyEvents(getDb(), { userId: user.id, page: parsePage(params.page), now: new Date() });

  if (page.items.length === 0 && page.page === 1) {
    return (
      <div className="grid max-w-prose gap-3 border-t border-rule pt-6">
        <h2 className="text-xl font-semibold">{copy.empty.title}</h2>
        <p className="text-base text-muted">{copy.empty.body}</p>
        {(await canUsePublicSide()) ? (
          <>
            <Link href={EVENT_SEARCH_PATH} className={actionClassName("primary", "justify-self-start")}>
              {copy.empty.browse}
            </Link>
            <Link href={SIGNED_IN_ROUTES.newEvent} className={actionClassName("quiet", "justify-self-start")}>
              {copy.empty.host}
            </Link>
          </>
        ) : null}
      </div>
    );
  }

  if (page.items.length === 0) {
    return (
      <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
        <h2 className="text-xl font-semibold">{copy.pastEnd.title(page.page)}</h2>
        <p className="text-base text-muted">{copy.pastEnd.body}</p>
        <Link
          href={hrefFor(1)}
          className="justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {copy.pastEnd.firstPage}
        </Link>
      </div>
    );
  }

  const covers = await loadCovers({ kind: "event", ids: page.items.map((item) => item.event.id) });
  return (
    <div className="grid gap-8">
      <EventGroup title={copy.upcoming} items={page.items.filter((item) => !item.isFinished)} covers={covers} locale={locale} />
      <EventGroup title={copy.finished} items={page.items.filter((item) => item.isFinished)} covers={covers} locale={locale} />
      <Pager page={page} hrefFor={hrefFor} locale={locale} />
    </div>
  );
}

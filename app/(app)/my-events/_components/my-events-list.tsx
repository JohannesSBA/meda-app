import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EventLine } from "@/app/(app)/_components/event-line";
import { TicketIcon } from "@/app/(app)/_components/icons";
import { MyPart } from "@/app/(app)/_components/my-part";
import { actionClassName } from "@/components/ui/action-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { Pager } from "@/components/ui/pager";
import { SectionHeading } from "@/components/ui/section-heading";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { MY_EVENTS_COPY } from "@/lib/my-events-copy";
import type { MyEvent } from "@/lib/events/rules";
import { listMyEvents } from "@/lib/events/queries";
import { parsePage } from "@/lib/pagination";
import { loadCovers } from "@/lib/pictures/service";
import { canUsePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PATH, eventPath, managePath, SIGNED_IN_ROUTES } from "@/lib/routes";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";

function hrefFor(page: number): string {
  return page > 1 ? `${SIGNED_IN_ROUTES.myEvents}?page=${page}` : SIGNED_IN_ROUTES.myEvents;
}

function EventGroup({ id, title, items, covers, locale }: { id: string; title: string; items: MyEvent[]; covers: ReadonlyMap<string, string>; locale: Locale }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <SectionHeading id={id} title={title} />
      <ul className="grid gap-1">
        {items.map((item) => (
          <EventLine
            key={item.event.id}
            event={item.event}
            cover={covers.get(item.event.id) ?? null}
            href={item.role.kind === "hosting" ? managePath(item.event.id) : eventPath(item.event.id)}
            value={<MyPart item={item} locale={locale} />}
            locale={locale}
          />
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

  const canHost = await canUsePublicSide();
  const hostLink = canHost ? (
    <Link href={SIGNED_IN_ROUTES.newEvent} className={actionClassName("quiet", "justify-self-start")}>
      {copy.empty.host}
    </Link>
  ) : null;

  if (page.items.length === 0 && page.page === 1) {
    return (
      <EmptyState Icon={TicketIcon} title={copy.empty.title} body={copy.empty.body}>
        {canHost ? (
          <Link href={EVENT_SEARCH_PATH} className={actionClassName("primary")}>
            {copy.empty.browse}
          </Link>
        ) : null}
        {hostLink}
      </EmptyState>
    );
  }

  if (page.items.length === 0) {
    return (
      <EmptyState Icon={TicketIcon} title={copy.pastEnd.title(page.page)} body={copy.pastEnd.body}>
        <Link href={hrefFor(1)} className={actionClassName("quiet")}>
          {copy.pastEnd.firstPage}
        </Link>
      </EmptyState>
    );
  }

  const covers = await loadCovers({ kind: "event", ids: page.items.map(({ event }) => event.id) });
  return (
    <div className="grid gap-8">
      <EventGroup id="upcoming" title={copy.upcoming} items={page.items.filter((item) => !item.isFinished)} covers={covers} locale={locale} />
      <EventGroup id="finished" title={copy.finished} items={page.items.filter((item) => item.isFinished)} covers={covers} locale={locale} />
      {hostLink}
      <Pager page={page} hrefFor={hrefFor} locale={locale} />
    </div>
  );
}

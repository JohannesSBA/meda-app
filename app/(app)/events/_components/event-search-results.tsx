import { io } from "next/cache";
import Link from "next/link";
import { EventSummary } from "@/app/(app)/_components/event-summary";
import { Pager } from "@/components/ui/pager";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { searchEvents } from "@/lib/events/queries";
import { parseSearchQuery } from "@/lib/events/search";
import { getLocale } from "@/lib/i18n/server";
import { parsePage } from "@/lib/pagination";
import { EVENT_SEARCH_PARAM, EVENT_SEARCH_PATH, eventPath } from "@/lib/routes";

function hrefFor(query: string, page: number): string {
  const params = new URLSearchParams();
  if (query) params.set(EVENT_SEARCH_PARAM, query);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `${EVENT_SEARCH_PATH}?${search}` : EVENT_SEARCH_PATH;
}

/** The search, with any database failure reported along with what was searched. */
const findEvents = withErrorReporting(
  (_db: Parameters<typeof searchEvents>[0], { query, page }: Parameters<typeof searchEvents>[1]) => ({
    operation: "events.search",
    details: { query, page },
  }),
  searchEvents,
);

/** Reads the query from the URL, searches on the server and shows one page of results. */
export async function EventSearchResults({ searchParams }: { searchParams: PageProps<"/events">["searchParams"] }) {
  const [params, locale] = await Promise.all([searchParams, getLocale()]);
  const copy = EVENT_SEARCH_COPY[locale];
  const query = parseSearchQuery(params[EVENT_SEARCH_PARAM]);
  // Results depend on the current time: read it per request, never in a prerender.
  await io();
  const page = await findEvents(getDb(), { query, page: parsePage(params.page), now: new Date() });

  return (
    <>
      <div className="grid gap-1">
        <h1 className="font-title text-4xl md:text-5xl">{query ? copy.resultsTitle(query) : copy.allTitle}</h1>
        <p className="text-base text-muted">{copy.matchHint}</p>
      </div>

      {page.items.length === 0 && page.page > 1 ? (
        <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
          <h2 className="text-xl font-semibold">{copy.pastEnd.title(page.page)}</h2>
          <p className="text-base text-muted">{copy.pastEnd.body}</p>
          <Link
            href={hrefFor(query, 1)}
            className="justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            {copy.pastEnd.firstPage}
          </Link>
        </div>
      ) : page.items.length === 0 ? (
        <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
          <h2 className="text-xl font-semibold">{query ? copy.empty.title(query) : copy.noEvents.title}</h2>
          <p className="text-base text-muted">{query ? copy.empty.body : copy.noEvents.body}</p>
          {query ? (
            <Link
              href={EVENT_SEARCH_PATH}
              className="justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {copy.empty.showAll}
            </Link>
          ) : null}
        </div>
      ) : (
        <section aria-label={copy.resultsLabel}>
          <ul className="divide-y divide-rule border-y border-rule">
            {page.items.map((event) => (
              <li key={event.id}>
                <EventSummary event={event} href={eventPath(event.id)} locale={locale} />
              </li>
            ))}
          </ul>
          <Pager page={page} hrefFor={(next) => hrefFor(query, next)} locale={locale} />
        </section>
      )}
    </>
  );
}


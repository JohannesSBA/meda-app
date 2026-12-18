import type { Metadata } from "next";
import { Suspense } from "react";
import { EventMap } from "@/app/(app)/events/_components/event-map";
import { EventSearchResults } from "@/app/(app)/events/_components/event-search-results";
import { ViewToggle } from "@/app/(app)/events/_components/view-toggle";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { getLocale } from "@/lib/i18n/server";
import { parseEventView, EVENT_SEARCH_PARAM, EVENT_VIEW_PARAM } from "@/lib/routes";
import { parseSearchQuery } from "@/lib/events/search";

export async function generateMetadata(): Promise<Metadata> {
  return { title: EVENT_SEARCH_COPY[await getLocale()].metaTitle };
}

function ResultsPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-4">
      <span className="h-10 w-2/3 max-w-md animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-20 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** Picks the list or the map from the URL. */
async function EventsView({ searchParams }: { searchParams: PageProps<"/events">["searchParams"] }) {
  const [params, locale] = await Promise.all([searchParams, getLocale()]);
  const view = parseEventView(params[EVENT_VIEW_PARAM]);
  return (
    <>
      <ViewToggle current={view} query={parseSearchQuery(params[EVENT_SEARCH_PARAM])} locale={locale} />
      {view === "map" ? <EventMap /> : <EventSearchResults searchParams={searchParams} />}
    </>
  );
}

/**
 * Browsing events: the header search's results, soonest first, a page at a time, or the same
 * upcoming events on a map (`?view=map`, issue #28).
 */
export default async function EventSearchPage({ searchParams }: PageProps<"/events">) {
  const copy = EVENT_SEARCH_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-6 px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<ResultsPlaceholder label={copy.loading} />}>
        <EventsView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

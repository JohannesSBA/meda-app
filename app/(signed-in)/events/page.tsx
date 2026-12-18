import type { Metadata } from "next";
import { Suspense } from "react";
import { EventSearchResults } from "@/app/(signed-in)/events/_components/event-search-results";
import { EVENT_SEARCH_COPY as copy } from "@/lib/event-search-copy";

export const metadata: Metadata = { title: copy.metaTitle };

function ResultsPlaceholder() {
  return (
    <div role="status" aria-label={copy.loading} className="grid gap-4">
      <span className="h-10 w-2/3 max-w-md animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-20 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** Results for the header's search box: upcoming events that match, soonest first, a page at a time. */
export default function EventSearchPage({ searchParams }: PageProps<"/events">) {
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-6 px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<ResultsPlaceholder />}>
        <EventSearchResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

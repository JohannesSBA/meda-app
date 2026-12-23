"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EventCard } from "@/app/(app)/_components/event-card";
import { EVENT_GRIDS, type EventGridColumns } from "@/app/(app)/_components/event-grid-styles";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import type { EventCardBatch } from "@/lib/events/cards";
import { AFTER_PARAM } from "@/lib/events/cursor";
import { useLocale } from "@/lib/i18n/locale-context";

/** Start loading this long before the end of the list is on screen, so scrolling rarely waits. */
const LOAD_AHEAD = "800px";

function withAfter(url: string, after: string): string {
  return `${url}${url.includes("?") ? "&" : "?"}${new URLSearchParams({ [AFTER_PARAM]: after })}`;
}

type EventGridProps = {
  /** The batch the server rendered. */
  first: EventCardBatch;
  /** The route that answers later batches, with the list's own params. */
  source: string;
  /** This page's own address: before JavaScript loads, "Show more events" opens the next batch there. */
  pageHref: string;
  columns?: EventGridColumns;
};

/**
 * Event cards that keep loading as the person scrolls. Starts over when `first` ends somewhere else
 * (new filters, or an event published meanwhile), because the later batches continue from its end.
 */
export function EventGrid(props: EventGridProps) {
  return <ScrollingGrid key={`${props.source} ${props.first.next}`} {...props} />;
}

function ScrollingGrid({ first, source, pageHref, columns = "page" }: EventGridProps) {
  const locale = useLocale();
  const copy = EVENT_SEARCH_COPY[locale];
  const [later, setLater] = useState<EventCardBatch[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle");
  const request = useRef<AbortController | null>(null);
  const more = useRef<HTMLAnchorElement>(null);
  const events = [first, ...later].flatMap((batch) => batch.events);
  const next = (later.at(-1) ?? first).next;

  const loadMore = useCallback(async () => {
    if (!next || request.current) return;
    const current = new AbortController();
    request.current = current;
    setStatus("loading");
    try {
      const response = await fetch(withAfter(source, next), { signal: current.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const batch = (await response.json()) as EventCardBatch;
      setLater((batches) => [...batches, batch]);
      setStatus("idle");
    } catch {
      // Stopped because the page was left: ready to continue when the person comes back. Server
      // failures are already reported by the route; the person can try again.
      setStatus(current.signal.aborted ? "idle" : "failed");
    } finally {
      if (request.current === current) request.current = null;
    }
  }, [next, source]);

  // Watches the end of the list. A new batch makes a new observer, which reports straight away when
  // the end is still in view, so a tall screen keeps filling.
  useEffect(() => {
    const end = more.current;
    if (!end || status !== "idle" || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadMore();
    }, { rootMargin: LOAD_AHEAD });
    observer.observe(end);
    return () => observer.disconnect();
  }, [loadMore, status]);

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  return (
    <section aria-label={copy.resultsLabel} className="grid gap-10">
      <ul className={EVENT_GRIDS[columns]}>
        {events.map((event) => (
          <li key={event.id}>
            <EventCard event={event} locale={locale} />
          </li>
        ))}
      </ul>
      {next ? (
        <div className="grid justify-items-center gap-3 text-center">
          {status === "failed" ? (
            <p role="alert" className="text-base">
              {copy.more.failed}
            </p>
          ) : null}
          <a
            ref={more}
            href={withAfter(pageHref, next)}
            aria-disabled={status === "loading"}
            onClick={(click) => {
              click.preventDefault();
              void loadMore();
            }}
            className="inline-flex min-h-11 items-center rounded-lg px-4 font-semibold text-clay ring-[1.5px] ring-current ring-inset transition-colors hover:bg-clay/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-disabled:cursor-wait aria-disabled:opacity-70"
          >
            {status === "loading" ? copy.more.loading : status === "failed" ? copy.more.retry : copy.more.show}
          </a>
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {later.length > 0 ? (next ? copy.more.shown(events.length) : copy.more.allShown(events.length)) : null}
      </p>
    </section>
  );
}

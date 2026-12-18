import Link from "next/link";
import { redirect } from "next/navigation";
import { EventSummary } from "@/app/(signed-in)/_components/event-summary";
import { actionClassName } from "@/components/ui/action-styles";
import { Pager } from "@/components/ui/pager";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { MY_EVENTS_COPY as copy } from "@/lib/my-events-copy";
import { listMyEvents, type MyEvent } from "@/lib/my-events";
import { parsePage } from "@/lib/pagination";
import { EVENT_SEARCH_PATH, SIGNED_IN_ROUTES } from "@/lib/routes";

function hrefFor(page: number): string {
  return page > 1 ? `${SIGNED_IN_ROUTES.myEvents}?page=${page}` : SIGNED_IN_ROUTES.myEvents;
}

function EventGroup({ title, items }: { title: string; items: MyEvent[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="grid gap-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      <ul className="divide-y divide-rule border-y border-rule">
        {items.map((item) => (
          <li key={item.event.id}>
            <EventSummary event={item.event} note={copy.role(item.role)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The signed-in person's events, a page at a time: coming up first, then finished. */
export async function MyEventsList({ searchParams }: { searchParams: PageProps<"/my-events">["searchParams"] }) {
  const [params, user] = await Promise.all([searchParams, getSignedInUser()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  const page = await listMyEvents(getDb(), { userId: user.id, page: parsePage(params.page), now: new Date() });

  if (page.items.length === 0 && page.page === 1) {
    return (
      <div className="grid max-w-prose gap-3 border-t border-rule pt-6">
        <h2 className="text-xl font-semibold">{copy.empty.title}</h2>
        <p className="text-base text-muted">{copy.empty.body}</p>
        <Link
          href={EVENT_SEARCH_PATH}
          className={actionClassName("primary", "justify-self-start")}
        >
          {copy.empty.browse}
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-8">
      <EventGroup title={copy.upcoming} items={page.items.filter((item) => !item.isFinished)} />
      <EventGroup title={copy.finished} items={page.items.filter((item) => item.isFinished)} />
      <Pager page={page} hrefFor={hrefFor} />
    </div>
  );
}

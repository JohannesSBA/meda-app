import type { Metadata } from "next";
import { Suspense } from "react";
import { MyEventsList } from "@/app/(signed-in)/my-events/_components/my-events-list";
import { MY_EVENTS_COPY as copy } from "@/lib/my-events-copy";

export const metadata: Metadata = { title: copy.metaTitle };

function ListPlaceholder() {
  return (
    <div role="status" aria-label={copy.loading} className="grid gap-3">
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-20 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** Events the signed-in person hosts or has booked, from the account menu's "Your events". */
export default function MyEventsPage({ searchParams }: PageProps<"/my-events">) {
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <div className="grid gap-1">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="text-base text-muted">{copy.intro}</p>
      </div>
      <Suspense fallback={<ListPlaceholder />}>
        <MyEventsList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

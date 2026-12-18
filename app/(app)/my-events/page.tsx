import type { Metadata } from "next";
import { Suspense } from "react";
import { MyEventsList } from "@/app/(app)/my-events/_components/my-events-list";
import { MY_EVENTS_COPY } from "@/lib/my-events-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const copy = MY_EVENTS_COPY[await getLocale()];
  return { title: copy.metaTitle };
}

function ListPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-3">
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-20 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** Events the signed-in person hosts or has booked, from the account menu's "Your events". */
export default async function MyEventsPage({ searchParams }: PageProps<"/my-events">) {
  const copy = MY_EVENTS_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <div className="grid gap-1">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="text-base text-muted">{copy.intro}</p>
      </div>
      <Suspense fallback={<ListPlaceholder label={copy.loading} />}>
        <MyEventsList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

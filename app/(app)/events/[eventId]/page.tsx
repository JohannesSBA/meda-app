import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EventDetails } from "@/app/(app)/events/[eventId]/_components/event-details";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { getLocale } from "@/lib/i18n/server";
import { getSignedInUser } from "@/lib/auth/server";
import { loadCanOpenEvent, loadEventDetails } from "@/lib/events/service";
import { ADDIS_ABABA_ZONE_LABEL, formatShortDate, formatTime } from "@/lib/format";
import { canUsePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PATH } from "@/lib/routes";

/** Title and share preview (Telegram, WhatsApp, …): the event's name, time and place. */
export async function generateMetadata({ params }: PageProps<"/events/[eventId]">): Promise<Metadata> {
  const { eventId } = await params;
  const [details, locale] = await Promise.all([loadEventDetails(eventId), getLocale()]);
  // Crawlers wait for metadata, so they get a real 404 status here; browsers get the not-found screen.
  if (!details) notFound();
  // A banned host's event (issue #80) stays open only to guests who already booked it, so they can
  // cancel; it says nothing to crawlers or share previews.
  if (details.hostBanned) return { robots: { index: false } };
  const { event } = details;
  // A private event (MED-19) says nothing here either: its name and place would give it away.
  if (event.visibility === "private" && !(await loadCanOpenEvent(event, (await getSignedInUser())?.id ?? null))) notFound();
  const copy = EVENT_PAGE_COPY[locale];
  const iso = event.startsAt.toISOString();
  const description = copy.share.description(
    `${formatShortDate(iso, locale)}, ${formatTime(iso, locale)} ${ADDIS_ABABA_ZONE_LABEL}`,
    `${event.venue}, ${event.area}`,
  );
  return {
    title: copy.metaTitle(event.title),
    description,
    // A link-only event still gets its share preview, but search engines leave it out.
    ...(event.visibility === "public" ? {} : { robots: { index: false } }),
    openGraph: { title: event.title, description, type: "website", siteName: "Meda" },
    twitter: { card: "summary", title: event.title, description },
  };
}

/** Back to browsing, for whoever can browse. */
async function BackToEvents({ label }: { label: string }) {
  if (!(await canUsePublicSide())) return null;
  return (
    <Link
      href={EVENT_SEARCH_PATH}
      className="justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      {label}
    </Link>
  );
}

/** An event's own public page: everything needed to decide to go (issue #27). */
export default async function EventPage({ params }: PageProps<"/events/[eventId]">) {
  const copy = EVENT_PAGE_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-6 px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={null}>
        <BackToEvents label={copy.back} />
      </Suspense>
      <Suspense
        fallback={
          <div role="status" aria-label={copy.loading} className="grid gap-4">
            <span className="h-12 w-2/3 animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
            <span className="h-40 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
          </div>
        }
      >
        <EventDetails params={params} />
      </Suspense>
    </main>
  );
}

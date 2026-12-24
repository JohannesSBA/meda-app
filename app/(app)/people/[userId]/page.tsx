import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EventGridPlaceholder } from "@/app/(app)/_components/event-grid-placeholder";
import { PersonProfile } from "@/app/(app)/people/[userId]/_components/person-profile";
import { getLocale } from "@/lib/i18n/server";
import { isPersonId } from "@/lib/people/rules";
import { loadPublicProfile } from "@/lib/people/service";
import { canUsePublicSide } from "@/lib/public-side";
import { PERSON_COPY } from "@/lib/person-copy";

export async function generateMetadata({ params }: PageProps<"/people/[userId]">): Promise<Metadata> {
  const { userId } = await params;
  const person = isPersonId(userId) && (await canUsePublicSide()) ? await loadPublicProfile(userId) : null;
  if (!person) notFound();
  // Reached from the person's events, not from a search for their name.
  return { title: PERSON_COPY[await getLocale()].metaTitle(person.name), robots: { index: false } };
}

/** A host's public profile, linked from the host card on their events (MED-38). */
export default async function PersonPage({ params, searchParams }: PageProps<"/people/[userId]">) {
  const copy = PERSON_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 content-start px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<EventGridPlaceholder label={copy.loading} />}>
        <PersonProfile params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteView } from "@/app/(app)/join/[code]/_components/invite-view";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { getLocale } from "@/lib/i18n/server";

// The invite code is a secret: keep it out of search engines and other sites' referrers.
export async function generateMetadata(): Promise<Metadata> {
  const copy = GROUPS_COPY[await getLocale()];
  return { title: copy.join.metaTitle, robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** A group's invite link (issue #34): shows the group and lets a signed-in person join it. */
export default function JoinPage({ params }: PageProps<"/join/[code]">) {
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-6 px-4 py-8 md:px-8 md:py-16">
      <Suspense fallback={<span className="h-32 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />}>
        <InviteView params={params} />
      </Suspense>
    </main>
  );
}

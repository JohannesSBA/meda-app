import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GroupDetails } from "@/app/(signed-in)/my-groups/[groupId]/_components/group-details";
import { GROUPS_COPY as copy } from "@/lib/groups-copy";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

export const metadata: Metadata = { title: copy.detail.metaTitle };

/** A group's own page, opened from "Your groups". */
export default function GroupPage({ params }: PageProps<"/my-groups/[groupId]">) {
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-6 px-4 py-8 md:px-8 md:py-12">
      <Link
        href={SIGNED_IN_ROUTES.myGroups}
        className="justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {copy.detail.back}
      </Link>
      <Suspense
        fallback={<span role="status" aria-label={copy.detail.loading} className="h-24 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />}
      >
        <GroupDetails params={params} />
      </Suspense>
    </main>
  );
}

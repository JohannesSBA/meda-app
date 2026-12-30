import type { Metadata } from "next";
import { Suspense } from "react";
import { MyGroupsList } from "@/app/(app)/my-groups/_components/my-groups-list";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const copy = GROUPS_COPY[await getLocale()];
  return { title: copy.metaTitle };
}

function ListPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-3">
      {[0, 1].map((row) => (
        <span key={row} className="h-16 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** The groups the signed-in person belongs to, and a form to start one. */
export default async function MyGroupsPage({ searchParams }: PageProps<"/my-groups">) {
  const copy = GROUPS_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-6 px-4 py-5 md:px-8 md:py-10">
      <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
      <Suspense fallback={<ListPlaceholder label={copy.loading} />}>
        <MyGroupsList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

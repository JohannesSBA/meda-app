import type { Metadata } from "next";
import { Suspense } from "react";
import { GroupsList } from "@/app/(app)/admin/groups/_components/groups-list";
import { ADMIN_GROUPS_COPY } from "@/lib/admin-groups-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: ADMIN_GROUPS_COPY[await getLocale()].metaTitle };
}

function ListPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-3">
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-28 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** Groups to verify, for admins (issue #79). Everyone else gets a 404 from GroupsList. */
export default async function AdminGroupsPage({ searchParams }: PageProps<"/admin/groups">) {
  const copy = ADMIN_GROUPS_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <div className="grid gap-1">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="max-w-prose text-base text-muted">{copy.intro}</p>
      </div>
      <Suspense fallback={<ListPlaceholder label={copy.loading} />}>
        <GroupsList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

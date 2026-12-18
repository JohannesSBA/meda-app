import type { Metadata } from "next";
import { Suspense } from "react";
import { createGroupAction } from "@/app/(app)/my-groups/actions";
import { MyGroupsList } from "@/app/(app)/my-groups/_components/my-groups-list";
import { NewGroupForm } from "@/app/(app)/my-groups/_components/new-group-form";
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
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-10 px-4 py-8 md:px-8 md:py-12">
      <div className="grid gap-6">
        <div className="grid gap-1">
          <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
          <p className="text-base text-muted">{copy.intro}</p>
        </div>
        <Suspense fallback={<ListPlaceholder label={copy.loading} />}>
          <MyGroupsList searchParams={searchParams} />
        </Suspense>
      </div>
      <section aria-labelledby="start-group" className="grid max-w-2xl gap-4">
        <h2 id="start-group" className="text-2xl font-semibold">
          {copy.form.title}
        </h2>
        <NewGroupForm action={createGroupAction} />
      </section>
    </main>
  );
}

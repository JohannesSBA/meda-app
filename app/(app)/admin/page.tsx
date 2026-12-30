import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminOverview } from "@/app/(app)/admin/_components/admin-overview";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: ADMIN_COPY[await getLocale()].metaTitle };
}

function Placeholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-3">
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-24 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/**
 * Meda's admin page (issue #80). Everyone who isn't an admin gets a 404 from AdminOverview.
 */
export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const copy = ADMIN_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-6 px-4 py-5 md:px-8 md:py-10">
      <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
      <Suspense fallback={<Placeholder label={copy.loading} />}>
        <AdminOverview searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardView } from "@/app/(app)/dashboard/_components/dashboard-view";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: DASHBOARD_COPY[await getLocale()].metaTitle };
}

function DashboardPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-6">
      <span className="h-12 w-2/3 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-20 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** Where people land after signing in: their next events, what's on soon, and their groups (issue #33). */
export default async function DashboardPage() {
  const copy = DASHBOARD_COPY[await getLocale()];
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<DashboardPlaceholder label={copy.loading} />}>
        <DashboardView />
      </Suspense>
    </main>
  );
}

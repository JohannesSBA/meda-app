import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminHeading } from "@/app/(app)/admin/_components/admin-heading";
import { PayoutsList } from "@/app/(app)/admin/payouts/_components/payouts-list";
import { ADMIN_PAYOUTS_COPY } from "@/lib/admin-payouts-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: ADMIN_PAYOUTS_COPY[await getLocale()].metaTitle };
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

/** Host payouts held for an admin to look at (issue #82). Everyone else gets a 404 from PayoutsList. */
export default async function AdminPayoutsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const copy = ADMIN_PAYOUTS_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-6 px-4 py-5 md:px-8 md:py-10">
      <AdminHeading title={copy.title} intro={copy.intro} />
      <Suspense fallback={<ListPlaceholder label={copy.loading} />}>
        <PayoutsList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

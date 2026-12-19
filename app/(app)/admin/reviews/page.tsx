import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewsList } from "@/app/(app)/admin/reviews/_components/reviews-list";
import { getLocale } from "@/lib/i18n/server";
import { REVIEW_COPY } from "@/lib/review-copy";

export async function generateMetadata(): Promise<Metadata> {
  return { title: REVIEW_COPY[await getLocale()].metaTitle };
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

/** Paid events red flags held before they go live (issue #86). Everyone but admins gets a 404 from ReviewsList. */
export default async function AdminReviewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const copy = REVIEW_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <div className="grid gap-1">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="max-w-prose text-base text-muted">{copy.intro}</p>
      </div>
      <Suspense fallback={<ListPlaceholder label={copy.loading} />}>
        <ReviewsList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminOverview } from "@/app/(app)/admin/_components/admin-overview";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { getLocale } from "@/lib/i18n/server";
import { ADMIN_ROUTES } from "@/lib/routes";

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

const SECTION_LINK =
  "inline-flex min-h-11 items-center rounded-md px-3 text-base font-semibold text-clay ring-1 ring-rule hover:bg-clay/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * Meda's admin page (issue #80). Everyone who isn't an admin gets a 404 from AdminOverview,
 * including the section links, which only render alongside it.
 */
export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const copy = ADMIN_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <div className="grid gap-1">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="max-w-prose text-base text-muted">{copy.intro}</p>
      </div>
      <Suspense fallback={<Placeholder label={copy.loading} />}>
        <nav aria-label={copy.sections.label} className="flex flex-wrap gap-2">
          <Link href={ADMIN_ROUTES.refunds} className={SECTION_LINK}>
            {copy.sections.refunds}
          </Link>
          <Link href={ADMIN_ROUTES.groups} className={SECTION_LINK}>
            {copy.sections.groups}
          </Link>
          <Link href={ADMIN_ROUTES.payouts} className={SECTION_LINK}>
            {copy.sections.payouts}
          </Link>
          <Link href={ADMIN_ROUTES.reports} className={SECTION_LINK}>
            {copy.sections.reports}
          </Link>
          <Link href={ADMIN_ROUTES.reviews} className={SECTION_LINK}>
            {copy.sections.reviews}
          </Link>
          <Link href={ADMIN_ROUTES.partners} className={SECTION_LINK}>
            {copy.sections.partners}
          </Link>
          <Link href={ADMIN_ROUTES.security} className={SECTION_LINK}>
            {copy.sections.security}
          </Link>
        </nav>
        <AdminOverview searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

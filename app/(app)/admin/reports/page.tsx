import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminHeading } from "@/app/(app)/admin/_components/admin-heading";
import { ReportsList } from "@/app/(app)/admin/reports/_components/reports-list";
import { getLocale } from "@/lib/i18n/server";
import { REPORT_COPY } from "@/lib/report-copy";

export async function generateMetadata(): Promise<Metadata> {
  return { title: REPORT_COPY[await getLocale()].admin.metaTitle };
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

/** Events guests reported (issue #85). Everyone but admins gets a 404 from ReportsList. */
export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const copy = REPORT_COPY[await getLocale()].admin;
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-6 px-4 py-5 md:px-8 md:py-10">
      <AdminHeading title={copy.title} intro={copy.intro} />
      <Suspense fallback={<ListPlaceholder label={copy.loading} />}>
        <ReportsList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

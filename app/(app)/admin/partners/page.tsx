import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminHeading } from "@/app/(app)/admin/_components/admin-heading";
import { LoadingRows } from "@/app/(app)/admin/partners/_components/loading-rows";
import { PartnersList } from "@/app/(app)/admin/partners/_components/partners-list";
import { ADMIN_PARTNERS_COPY } from "@/lib/admin-partners-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: ADMIN_PARTNERS_COPY[await getLocale()].metaTitle };
}

/** Pitches and organizations with a deal, for admins (MED-17). Everyone else gets a 404 from PartnersList. */
export default async function AdminPartnersPage({ searchParams }: PageProps<"/admin/partners">) {
  const copy = ADMIN_PARTNERS_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-6 px-4 py-5 md:px-8 md:py-10">
      <AdminHeading title={copy.title} intro={copy.intro} />
      <Suspense fallback={<LoadingRows label={copy.loading} />}>
        <PartnersList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

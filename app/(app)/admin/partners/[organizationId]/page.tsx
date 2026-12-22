import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingRows } from "@/app/(app)/admin/partners/_components/loading-rows";
import { PartnerDetails } from "@/app/(app)/admin/partners/[organizationId]/_components/partner-details";
import { ADMIN_PARTNERS_COPY } from "@/lib/admin-partners-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: ADMIN_PARTNERS_COPY[await getLocale()].metaTitle };
}

/** One partner's deal, payments and owner (MED-17). Everyone but admins gets a 404 from PartnerDetails. */
export default async function AdminPartnerPage({ params, searchParams }: PageProps<"/admin/partners/[organizationId]">) {
  const copy = ADMIN_PARTNERS_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-10 px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<LoadingRows label={copy.loading} />}>
        <PartnerDetails params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

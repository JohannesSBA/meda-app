import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { addPartnerAction } from "@/app/(app)/admin/partners/actions";
import { LoadingRows } from "@/app/(app)/admin/partners/_components/loading-rows";
import { PartnerForm } from "@/app/(app)/admin/partners/_components/partner-form";
import { LINK } from "@/app/(app)/admin/partners/_components/styles";
import { isAdmin } from "@/lib/admin/access";
import { ADMIN_PARTNERS_COPY } from "@/lib/admin-partners-copy";
import { getSignedInUser } from "@/lib/auth/server";
import { getLocale } from "@/lib/i18n/server";
import { ADMIN_ROUTES } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: ADMIN_PARTNERS_COPY[await getLocale()].metaTitle };
}

async function NewPartner() {
  const [user, locale] = await Promise.all([getSignedInUser(), getLocale()]);
  if (!user || !(await isAdmin(user.id))) notFound();
  const copy = ADMIN_PARTNERS_COPY[locale];
  return (
    <>
      <div className="grid gap-1">
        <Link href={ADMIN_ROUTES.partners} className={LINK}>
          {copy.back}
        </Link>
        <h1 className="font-title text-4xl md:text-5xl">{copy.newTitle}</h1>
        <p className="max-w-prose text-base text-muted">{copy.newIntro}</p>
      </div>
      <PartnerForm action={addPartnerAction} />
    </>
  );
}

/** Adds a partner and invites its owner (MED-17). Admins only; everyone else gets a 404. */
export default async function NewPartnerPage() {
  const copy = ADMIN_PARTNERS_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<LoadingRows label={copy.loading} />}>
        <NewPartner />
      </Suspense>
    </main>
  );
}

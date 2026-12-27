import type { Metadata } from "next";
import { Suspense } from "react";
import { PartnerInviteView } from "@/app/(app)/partner-invite/[code]/_components/partner-invite-view";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_INVITE_COPY } from "@/lib/partner-invite-copy";
import { PRIVATE_REFERRER_POLICY } from "@/lib/security-headers";

// The code is a secret: keep it out of search engines and other sites' referrers.
export async function generateMetadata(): Promise<Metadata> {
  return { title: PARTNER_INVITE_COPY[await getLocale()].metaTitle, robots: { index: false, follow: false }, referrer: PRIVATE_REFERRER_POLICY };
}

/** The link emailed to a partner's owner (MED-17). Open to signed-out visitors, who need to sign up first. */
export default function PartnerInvitePage({ params }: PageProps<"/partner-invite/[code]">) {
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-6 px-4 py-8 md:px-8 md:py-16">
      <Suspense fallback={<span className="h-32 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />}>
        <PartnerInviteView params={params} />
      </Suspense>
    </main>
  );
}

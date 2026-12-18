import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileDetails } from "@/app/(app)/profile/_components/profile-details";
import { getLocale } from "@/lib/i18n/server";
import { PROFILE_COPY } from "@/lib/profile-copy";

export async function generateMetadata(): Promise<Metadata> {
  return { title: PROFILE_COPY[await getLocale()].metaTitle };
}

function ProfilePlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex items-center gap-6">
      <span className="size-32 animate-pulse rounded-full bg-rule motion-reduce:animate-none" />
      <span className="h-10 w-48 animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
    </div>
  );
}

/** The signed-in person's profile, from the account menu's "View profile". Replaces the old /account screen. */
export default async function ProfilePage() {
  const copy = PROFILE_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<ProfilePlaceholder label={copy.loading} />}>
        <ProfileDetails />
      </Suspense>
    </main>
  );
}

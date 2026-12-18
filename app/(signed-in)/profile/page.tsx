import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileDetails } from "@/app/(signed-in)/profile/_components/profile-details";
import { PROFILE_COPY as copy } from "@/lib/profile-copy";

export const metadata: Metadata = { title: copy.metaTitle };

function ProfilePlaceholder() {
  return (
    <div role="status" aria-label={copy.loading} className="flex items-center gap-6">
      <span className="size-32 animate-pulse rounded-full bg-rule motion-reduce:animate-none" />
      <span className="h-10 w-48 animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
    </div>
  );
}

/** The signed-in person's profile, from the account menu's "View profile". Replaces the old /account screen. */
export default function ProfilePage() {
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<ProfilePlaceholder />}>
        <ProfileDetails />
      </Suspense>
    </main>
  );
}

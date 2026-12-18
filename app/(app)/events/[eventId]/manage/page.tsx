import type { Metadata } from "next";
import { Suspense } from "react";
import { ManageScreen } from "@/app/(app)/events/[eventId]/manage/_components/manage-screen";
import { MANAGE_COPY as copy } from "@/lib/manage-copy";

export const metadata: Metadata = { title: copy.metaTitle, robots: { index: false } };

/** The host's screen for one event (issue #32): edit it, see who's coming, message them, or cancel. */
export default function ManagePage({ params }: PageProps<"/events/[eventId]/manage">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-10 px-4 py-8 md:px-8 md:py-12">
      <Suspense
        fallback={
          <div role="status" aria-label={copy.loading} className="grid gap-3">
            <span className="h-10 w-2/3 animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
            <span className="h-96 animate-pulse rounded-lg bg-rule/60 motion-reduce:animate-none" />
          </div>
        }
      >
        <ManageScreen params={params} />
      </Suspense>
    </main>
  );
}

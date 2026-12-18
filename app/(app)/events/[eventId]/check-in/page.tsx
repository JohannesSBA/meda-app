import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckInScreen } from "@/app/(app)/events/[eventId]/check-in/_components/check-in-screen";
import { CHECK_IN_COPY as copy } from "@/lib/ticket-copy";

export const metadata: Metadata = { title: copy.title, robots: { index: false } };

/** The host's check-in screen at the event (issue #31): scan tickets, or find people by name. */
export default function CheckInPage({ params }: PageProps<"/events/[eventId]/check-in">) {
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-6 px-4 py-8 md:px-8 md:py-12">
      <Suspense
        fallback={
          <div role="status" aria-label={copy.loading} className="grid gap-3">
            <span className="h-10 w-2/3 animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
            <span className="h-48 animate-pulse rounded-lg bg-rule/60 motion-reduce:animate-none" />
          </div>
        }
      >
        <CheckInScreen params={params} />
      </Suspense>
    </main>
  );
}

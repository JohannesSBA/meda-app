import type { Metadata } from "next";
import { Suspense } from "react";
import { TicketView } from "@/app/(app)/tickets/[bookingId]/_components/ticket-view";
import { TICKET_COPY as copy } from "@/lib/ticket-copy";

export const metadata: Metadata = { title: copy.title, robots: { index: false } };

/** A guest's ticket for one confirmed booking (issue #31). */
export default function TicketPage({ params }: PageProps<"/tickets/[bookingId]">) {
  return (
    <main className="mx-auto grid w-full max-w-md flex-1 content-start gap-6 px-4 py-8 md:py-12">
      <Suspense
        fallback={
          <div role="status" aria-label={copy.loading} className="grid gap-4">
            <span className="h-10 w-2/3 animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
            <span className="aspect-square animate-pulse rounded-lg bg-rule/60 motion-reduce:animate-none" />
          </div>
        }
      >
        <TicketView params={params} />
      </Suspense>
    </main>
  );
}

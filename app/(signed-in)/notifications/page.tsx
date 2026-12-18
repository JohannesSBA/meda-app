import type { Metadata } from "next";
import { Suspense } from "react";
import { NotificationsList } from "@/app/(signed-in)/notifications/_components/notifications-list";
import { NOTIFICATIONS_COPY as copy } from "@/lib/notifications-copy";

export const metadata: Metadata = { title: copy.metaTitle };

function ListPlaceholder() {
  return (
    <div role="status" aria-label={copy.loading} className="grid gap-3">
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-20 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** The signed-in person's notifications, from the bell in the header. */
export default function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <div className="grid gap-1">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="text-base text-muted">{copy.intro}</p>
      </div>
      <Suspense fallback={<ListPlaceholder />}>
        <NotificationsList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

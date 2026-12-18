"use client";

import { ActionButton } from "@/components/ui/action-button";
import { NOTIFICATIONS_COPY } from "@/lib/notifications-copy";

const copy = NOTIFICATIONS_COPY.error;

/** Shown when the list fails to load; the error itself was already reported on the server. */
export default function NotificationsError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-3 px-4 py-8 md:px-8 md:py-12">
      <h1 className="font-title text-4xl">{copy.title}</h1>
      <p className="max-w-prose text-lg text-muted">{copy.body}</p>
      <ActionButton className="justify-self-start" onClick={() => retry()}>
        {copy.retry}
      </ActionButton>
    </main>
  );
}

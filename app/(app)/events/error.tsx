"use client";

import { ActionButton } from "@/components/ui/action-button";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { useLocale } from "@/lib/i18n/locale-context";

/** Shown when the search fails; the error itself was already reported on the server. */
export default function EventSearchError({ retry }: { retry: () => void }) {
  const copy = EVENT_SEARCH_COPY[useLocale()].error;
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

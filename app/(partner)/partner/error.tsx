"use client";

import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

/** Shown when a workspace page fails to load; the error itself was already reported on the server. */
export default function WorkspaceError({ retry }: { retry: () => void }) {
  const copy = PARTNER_WORKSPACE_COPY[useLocale()].error;
  return (
    <main className="grid w-full flex-1 content-start gap-3 px-4 py-8 md:px-0 md:py-12">
      <h1 className="font-title text-4xl">{copy.title}</h1>
      <p className="max-w-prose text-lg text-muted">{copy.body}</p>
      <ActionButton className="justify-self-start" onClick={() => retry()}>
        {copy.retry}
      </ActionButton>
    </main>
  );
}

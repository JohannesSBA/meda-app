"use client";

import { ActionButton } from "@/components/ui/action-button";
import { useToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { MANAGE_COPY } from "@/lib/manage-copy";

/** Shares a link: a phone's own share sheet where there is one, and otherwise a copy to paste. */
export function ShareButton({ url, title }: { url: string; title: string }) {
  const words = MANAGE_COPY[useLocale()].share;
  const toast = useToast();

  async function share() {
    try {
      // Computers have a share sheet too, but there people paste links.
      if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      toast({ kind: "success", text: words.copied });
    } catch (error) {
      // Closing the share sheet is a choice, not a problem.
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast({ kind: "error", text: words.byHand(url) });
    }
  }

  return (
    <ActionButton variant="quiet" onClick={share}>
      {words.button}
    </ActionButton>
  );
}

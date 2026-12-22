"use client";

import { useState } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";

/** A link to share, ready to select or copy in one tap. */
export function CopyLink({ id, url, words }: { id: string; url: string; words: { label: string; copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard refused (an old browser, or no permission): the field stays there to copy by hand.
    }
  }

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className={LABEL}>
        {words.label}
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id={id}
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          className={`${FIELD} min-w-0 flex-1 font-mono text-sm`}
        />
        <ActionButton variant="quiet" onClick={copyLink} aria-live="polite">
          {copied ? words.copied : words.copy}
        </ActionButton>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { useLocale } from "@/lib/i18n/locale-context";

/** The group's invite link, ready to select or copy in one tap. */
export function InviteLink({ url }: { url: string }) {
  const copy = GROUPS_COPY[useLocale()].detail.invite;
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
      <label htmlFor="invite-link" className={LABEL}>
        {copy.label}
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id="invite-link"
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          className={`${FIELD} min-w-0 flex-1 font-mono text-sm`}
        />
        <ActionButton variant="quiet" onClick={copyLink} aria-live="polite">
          {copied ? copy.copied : copy.copy}
        </ActionButton>
      </div>
    </div>
  );
}

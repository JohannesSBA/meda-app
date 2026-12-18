"use client";

import { useActionState } from "react";
import type { ManageNotice } from "@/app/(app)/events/[eventId]/manage/actions";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { MANAGE_COPY } from "@/lib/manage-copy";

const idle: ManageNotice = { tone: "idle", message: null };

/** Cancels the event for everyone, once the host ticks the box to say they mean it. */
export function CancelEventForm({ action }: { action: (previous: ManageNotice, formData: FormData) => Promise<ManageNotice> }) {
  const copy = MANAGE_COPY[useLocale()];
  const [state, formAction, pending] = useActionState(action, idle);
  return (
    <form action={formAction} className="grid gap-3">
      <label className="flex items-start gap-3 text-base">
        <input type="checkbox" name="confirm" value="yes" required className="mt-1 size-5 accent-clay" />
        {copy.cancelConfirm}
      </label>
      <ActionButton type="submit" disabled={pending} className="justify-self-start">
        {pending ? copy.cancelling : copy.cancelButton}
      </ActionButton>
      {state.tone === "error" && state.message ? (
        <p role="alert" className="text-base font-medium text-clay">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

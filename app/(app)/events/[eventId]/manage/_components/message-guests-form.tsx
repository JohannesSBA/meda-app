"use client";

import { useActionState } from "react";
import type { ManageNotice } from "@/app/(app)/events/[eventId]/manage/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { MANAGE_COPY as copy } from "@/lib/manage-copy";

const idle: ManageNotice = { tone: "idle", message: null };

/** A short note emailed to everyone holding spots ("bring a dark shirt"). */
export function MessageGuestsForm({ action, max }: { action: (previous: ManageNotice, formData: FormData) => Promise<ManageNotice>; max: number }) {
  const [state, formAction, pending] = useActionState(action, idle);
  return (
    <form action={formAction} className="grid gap-2">
      <label htmlFor="note" className={LABEL}>
        {copy.messageLabel}
      </label>
      <textarea id="note" name="note" rows={3} maxLength={max} required aria-describedby="note-hint" className={FIELD} />
      <p id="note-hint" className="text-sm text-muted">
        {copy.messageHint(max)}
      </p>
      <ActionButton type="submit" variant="quiet" disabled={pending} className="justify-self-start">
        {pending ? copy.sending : copy.send}
      </ActionButton>
      {state.message ? (
        <p role="status" className={state.tone === "error" ? "text-base font-medium text-clay" : "text-base font-medium"}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

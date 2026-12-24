"use client";

import { useActionState } from "react";
import type { ManageNotice } from "@/app/(app)/events/[eventId]/manage/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";

const idle: ManageNotice = { tone: "idle", message: null };

/** A short note emailed to everyone holding spots ("bring a dark shirt"). */
export function MessageGuestsForm({ action, max }: { action: (previous: ManageNotice, formData: FormData) => Promise<ManageNotice>; max: number }) {
  const copy = MANAGE_COPY[useLocale()];
  const [state, formAction, pending] = useActionState(action, idle);
  const noteError = fieldErrorOf(state, "note");
  return (
    <form action={formAction} className="grid gap-2">
      <label htmlFor="note" className={LABEL}>
        {copy.messageLabel}
      </label>
      <textarea id="note" name="note" rows={3} maxLength={max} required {...fieldErrorProps("note", noteError, "note-hint")} className={FIELD} />
      <p id="note-hint" className="text-sm text-muted">
        {copy.messageHint(max)}
      </p>
      <FieldError of="note" message={noteError} />
      <ActionButton type="submit" variant="quiet" disabled={pending} className="justify-self-start">
        {pending ? copy.sending : copy.send}
      </ActionButton>
      <ActionToast state={state} />
    </form>
  );
}

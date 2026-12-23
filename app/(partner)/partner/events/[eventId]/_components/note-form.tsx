"use client";

import { useActionState } from "react";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import type { NoteState } from "@/app/(partner)/partner/events/[eventId]/actions";
import { FIELD } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { EVENT_NOTE_MAX } from "@/lib/organizations/event-note-rules";
import { PARTNER_EVENTS_COPY } from "@/lib/partner-events-copy";

type NoteFormProps = {
  /** The note as it was when the page loaded, or null when there is none. */
  saved: { body: string; savedAt: string } | null;
  action: (previous: NoteState, formData: FormData) => Promise<NoteState>;
};

export function NoteForm({ saved, action }: NoteFormProps) {
  const copy = PARTNER_EVENTS_COPY[useLocale()].note;
  const [state, submit, isSaving] = useActionState(action, null);
  const refused = state && "error" in state ? state : null;
  const body = refused ? refused.body : (saved?.body ?? "");
  return (
    <form action={submit} className="grid gap-3">
      <input type="hidden" name="seen" value={(refused ? refused.seen : saved?.savedAt) ?? ""} />
      {/* Keyed by what it starts from, so it shows the saved note after a save and keeps what was typed after a refusal. */}
      <textarea key={body} name="body" rows={4} maxLength={EVENT_NOTE_MAX} defaultValue={body} aria-label={copy.label} aria-describedby={refused ? "note-error" : undefined} className={FIELD} />
      <FormStatus state={state} errorId="note-error" />
      {refused?.current === undefined ? null : (
        <div className="grid gap-1 rounded-lg bg-ink/6 px-4 py-3 text-base">
          <p className="font-semibold">{copy.now}</p>
          <p className="break-words whitespace-pre-line">{refused.current ?? copy.nowEmpty}</p>
        </div>
      )}
      <ActionButton type="submit" variant="quiet" disabled={isSaving} className="justify-self-start">
        {isSaving ? copy.saving : copy.save}
      </ActionButton>
    </form>
  );
}

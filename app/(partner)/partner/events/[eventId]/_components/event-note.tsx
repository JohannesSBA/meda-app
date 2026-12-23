import { NoteForm } from "@/app/(partner)/partner/events/[eventId]/_components/note-form";
import { saveNoteAction } from "@/app/(partner)/partner/events/[eventId]/actions";
import { formatDay } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { loadEventNote } from "@/lib/organizations/workspace";
import { PARTNER_EVENTS_COPY } from "@/lib/partner-events-copy";
import { addisAbabaDate } from "@/lib/time";

/** What the team wrote down about one of its events (MED-57), and the form to change it. */
export async function EventNote({ eventId, organizationId, locale }: { eventId: string; organizationId: string; locale: Locale }) {
  const note = await loadEventNote({ eventId, organizationId });
  const copy = PARTNER_EVENTS_COPY[locale].note;
  const day = note ? formatDay(addisAbabaDate(note.updatedAt), locale) : null;
  return (
    <section aria-labelledby="note-title" className="grid gap-3">
      <div className="grid gap-1">
        <h2 id="note-title" className="text-2xl font-semibold">
          {copy.title}
        </h2>
        <p className="text-base text-muted">
          {copy.intro}
          {day ? ` ${note?.by ? copy.savedBy(note.by, day) : copy.savedOn(day)}.` : null}
        </p>
      </div>
      <NoteForm saved={note ? { body: note.body, savedAt: note.updatedAt.toISOString() } : null} action={saveNoteAction.bind(null, eventId)} />
    </section>
  );
}

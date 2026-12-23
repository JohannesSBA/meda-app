/** What a partner's note about an event may be (MED-57). Pure. */

export const EVENT_NOTE_MAX = 2000;

/** The note as typed, with the browser's line endings made plain, or null when it is too long. Empty means no note. */
export function parseEventNote(value: FormDataEntryValue | null): string | null {
  const body = typeof value === "string" ? value.replaceAll("\r\n", "\n").trim() : "";
  return body.length > EVENT_NOTE_MAX ? null : body;
}

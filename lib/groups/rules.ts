import { GROUPS_COPY } from "@/lib/groups-copy";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

/**
 * Group rules shared by the database schema, the server and the "Start a group" form.
 * Kept free of database and server code so the form can import it without bloating the page.
 *
 * A team plays together under one name; a pickup group is a regular open game (the Tuesday
 * night futsal); a club runs several teams or activities.
 */
export const GROUP_KINDS = ["team", "pickup", "club"] as const;
export type GroupKind = (typeof GROUP_KINDS)[number];

/** Organizers can change the group; members belong to it. */
export const GROUP_ROLES = ["organizer", "member"] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

export const GROUP_NAME_MAX_LENGTH = 60;
export const GROUP_AREA_MAX_LENGTH = 60;

export function isGroupKind(value: string): value is GroupKind {
  return (GROUP_KINDS as readonly string[]).includes(value);
}

export type NewGroupInput = { name: string; kind: GroupKind; area: string };

/** What the "Start a group" form shows after a failed submit. */
export type NewGroupFormState = {
  error: string;
  /** The input the error is about, when it is about one: it shows beside that field. */
  field?: string;
  /** Echoed back so the form keeps what the person typed. */
  values: { name: string; kind: string; area: string };
} | null;

type Parsed<T> = { ok: true; input: T } | { ok: false; error: string; field: string };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/** Validates the "Start a group" form, with errors in the reader's language. */
export function parseNewGroup(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<NewGroupInput> {
  const errors = GROUPS_COPY[locale].form.errors;
  const name = text(formData, "name");
  const kind = text(formData, "kind");
  const area = text(formData, "area");
  if (!name) return { ok: false, error: errors.nameRequired, field: "name" };
  if (name.length > GROUP_NAME_MAX_LENGTH) return { ok: false, error: errors.nameTooLong, field: "name" };
  if (!isGroupKind(kind)) return { ok: false, error: errors.kindRequired, field: "kind" };
  if (area.length > GROUP_AREA_MAX_LENGTH) return { ok: false, error: errors.areaTooLong, field: "area" };
  return { ok: true, input: { name, kind, area } };
}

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

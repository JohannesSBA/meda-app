/** Who can open and book an event (MED-19). Pure, so the form uses it too; the rule is `canOpenEvent` in lib/events/rules.ts. */
export const EVENT_VISIBILITIES = ["private", "link", "public"] as const;
export type EventVisibility = (typeof EVENT_VISIBILITIES)[number];

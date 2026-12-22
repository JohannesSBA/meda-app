import type { HostedView } from "@/lib/events/queries";

/** `?view=past` on a public profile shows events that are over. */
export const HOSTED_VIEW_PARAM = "view";

/** The view named in the URL, or null when it names none, so the page can pick the one with something in it. */
export function parseHostedView(value: string | string[] | null | undefined): HostedView | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "upcoming" || raw === "past" ? raw : null;
}

/** Whether a URL segment could be a person's id. Ids come from the sign-in provider, so this only keeps out what no provider makes. */
export function isPersonId(value: string): boolean {
  return /^[\w-]{1,128}$/.test(value);
}

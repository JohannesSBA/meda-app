/** Shared look for text links, so they stay in step. This one is for links in or beside other text. */
export const TEXT_LINK =
  "rounded-sm font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** A text link on a line of its own, such as "All events": as easy to tap as a button. */
export const LONE_LINK = `${TEXT_LINK} tap-area justify-self-start text-base`;

import { LANDING_COPY } from "@/lib/landing-copy";

/** What every email calls the app. The name itself is set in one place, for the pages too. */
export const BRAND = LANDING_COPY.brand;

/** The logo as a picture, because inboxes don't draw SVG. Served from the app's own address. */
export const LOGO_PATH = "/app-icon-192.png";

/** Email can't read CSS variables, so these repeat app/globals.css. `tests/repo.tests/email-theme.test.ts` keeps the two in step. */
export const EMAIL_COLORS = {
  light: { paper: "#f3eddf", ink: "#17201a", muted: "#4f574f", rule: "#d9d0bc", clay: "#c43200", "on-clay": "#f3eddf" },
  dark: { paper: "#111712", ink: "#ece6d6", muted: "#a9ad9f", rule: "#2c362e", clay: "#ff7a4d", "on-clay": "#111712" },
} as const;

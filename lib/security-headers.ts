/** What browsers are told a Meda page may do (docs/adr/0003-browser-protections.md). next.config.ts sends these. */

type Header = { key: string; value: string };

/**
 * The places a page may load things from. Pictures and map tiles may come from any https address,
 * because where they live is a setting read when the app runs, and this policy is fixed when the
 * image is built.
 */
export function contentSecurityPolicy({ isDevServer }: { isDevServer: boolean }): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // Next writes small inline scripts into every page. React's development tools need eval.
    "script-src": ["'self'", "'unsafe-inline'", ...(isDevServer ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'"],
    "connect-src": ["'self'"],
    // The small map on an event's page when Geoapify isn't set up (lib/maps/links.ts).
    "frame-src": ["https://www.openstreetmap.org"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    // Paying without JavaScript submits a form that ends on Chapa's checkout.
    "form-action": ["'self'", "https://*.chapa.co"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ");
}

/** Sent with everything Meda serves. */
export function siteHeaders({ isDevServer }: { isDevServer: boolean }): Header[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy({ isDevServer }) },
    // The same as frame-ancestors, for browsers too old to know it.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // The camera scans tickets and location finds events nearby. Meda uses nothing else.
    { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()" },
    // Browsers ignore this over plain http, so it changes nothing on a laptop.
    { key: "Strict-Transport-Security", value: "max-age=31536000" },
  ];
}

/**
 * Tells other sites nothing about the page someone came from. Not "no-referrer": with that, a form
 * sent before the page's scripts have loaded carries `Origin: null`, and Next.js refuses it.
 */
export const PRIVATE_REFERRER_POLICY = "same-origin";

/** Also sent with screens that show or take account details: never leak the path to other sites, never cached. */
export const ACCOUNT_SCREEN_HEADERS: Header[] = [
  { key: "Referrer-Policy", value: PRIVATE_REFERRER_POLICY },
  { key: "Cache-Control", value: "private, no-store" },
];

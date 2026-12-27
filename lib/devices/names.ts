import { defineCopies } from "@/lib/i18n/copy";
import type { Locale } from "@/lib/i18n/locales";

/**
 * A rough name for the device someone signed in on (MED-43), such as "Phone, Chrome". Meda keeps
 * this and never the browser's full description of itself or the network address.
 */
const KINDS = ["phone", "tablet", "computer"] as const;
const BROWSERS = ["chrome", "safari", "firefox", "edge", "opera", "samsung", "other"] as const;
type Kind = (typeof KINDS)[number];
type Browser = (typeof BROWSERS)[number];
export type DeviceCode = `${Kind}-${Browser}`;

/** In order: most browsers also call themselves Chrome or Safari. */
const BROWSER_MARKS: readonly [RegExp, Browser][] = [
  [/Edg(e|A|iOS)?\//, "edge"],
  [/OPR\/|Opera|OPiOS\//, "opera"],
  [/SamsungBrowser\//, "samsung"],
  [/Firefox\/|FxiOS\//, "firefox"],
  [/Chrome\/|CriOS\/|Chromium\//, "chrome"],
  [/Safari\//, "safari"],
];

export function deviceFrom(userAgent: string | null | undefined): DeviceCode | null {
  if (!userAgent) return null;
  const kind: Kind = /iPad|Android(?!.*Mobile)/.test(userAgent) ? "tablet" : /Mobi|iPhone/.test(userAgent) ? "phone" : "computer";
  const browser = BROWSER_MARKS.find(([mark]) => mark.test(userAgent))?.[1] ?? "other";
  return `${kind}-${browser}`;
}

const en = {
  kinds: { phone: "Phone", tablet: "Tablet", computer: "Computer" } as Record<Kind, string>,
  browsers: { chrome: "Chrome", safari: "Safari", firefox: "Firefox", edge: "Edge", opera: "Opera", samsung: "Samsung Internet", other: "" } as Record<Browser, string>,
  unknown: "A device",
};
const am: typeof en = {
  kinds: { phone: "ስልክ", tablet: "ታብሌት", computer: "ኮምፒውተር" },
  browsers: en.browsers,
  unknown: "አንድ መሣሪያ",
};
const COPY = defineCopies(en, am);

/** What to call the device, from what Meda stored or an address said; anything unknown gets a plain word. */
export function deviceName(code: string | null | undefined, locale: Locale): string {
  const copy = COPY[locale];
  const [kind, browser] = (code ?? "").split("-");
  if (!KINDS.includes(kind as Kind)) return copy.unknown;
  const name = BROWSERS.includes(browser as Browser) ? copy.browsers[browser as Browser] : "";
  return name ? `${copy.kinds[kind as Kind]}, ${name}` : copy.kinds[kind as Kind];
}

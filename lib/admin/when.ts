import { formatShortDate, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

/** A moment on an admin screen, such as "Wed, Dec 30, 1:44 AM". */
export function adminMoment(date: Date, locale: Locale): string {
  const iso = date.toISOString();
  return `${formatShortDate(iso, locale)}, ${formatTime(iso, locale)}`;
}

import type { ReactNode } from "react";
import { LocaleProvider } from "@/lib/i18n/locale-context";
import { LOCALE_TAGS } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";

/**
 * Reads the reader's language once and hands it to everything below: client components through
 * `useLocale()`, and screen readers and fonts through `lang`. Reads a cookie, so render it inside
 * <Suspense>. `contents` keeps the wrapper out of the page's layout.
 */
export async function LocaleFrame({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <LocaleProvider locale={locale}>
      <div lang={LOCALE_TAGS[locale]} className="contents">
        {children}
      </div>
    </LocaleProvider>
  );
}

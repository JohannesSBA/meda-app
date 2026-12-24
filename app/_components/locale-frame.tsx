import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { LocaleProvider } from "@/lib/i18n/locale-context";
import { LOCALE_TAGS } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";

/**
 * Reads the reader's language once and hands it to everything below: client components through
 * `useLocale()`, and screen readers and fonts through `lang`. Reads a cookie, so render it inside
 * <Suspense>. `contents` keeps the wrapper out of the page's layout. It also mounts the toasts
 * (issue #102), which speak the same language; `toastsAboveTabBar` keeps them clear of a fixed
 * phone tab bar.
 */
export async function LocaleFrame({ children, toastsAboveTabBar = false }: { children: ReactNode; toastsAboveTabBar?: boolean }) {
  const locale = await getLocale();
  return (
    <LocaleProvider locale={locale}>
      <div lang={LOCALE_TAGS[locale]} className="contents">
        <Toaster aboveTabBar={toastsAboveTabBar}>{children}</Toaster>
      </div>
    </LocaleProvider>
  );
}

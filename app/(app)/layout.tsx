import { Suspense } from "react";
import { AppHeader, AppHeaderFrame } from "@/app/(app)/_components/app-header";
import { LocaleFrame } from "@/app/_components/locale-frame";
import { ReaderSiteFooter } from "@/app/_components/site-footer";

/**
 * Shared frame for every in-app screen: the ones that need an account (proxy.ts sends signed-out
 * visitors to sign in) and public ones like event browsing, where the header offers sign-in instead.
 * Every word below depends on the reader's language (a cookie), so it all renders per request;
 * the prerendered shell is just the header's frame.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<AppHeaderFrame />}>
      <LocaleFrame>
        <AppHeader />
        {children}
        <ReaderSiteFooter />
      </LocaleFrame>
    </Suspense>
  );
}

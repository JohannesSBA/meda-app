import { FeatureFlagsFrame } from "@/components/feature-flags/frame";
import { Suspense } from "react";
import { AppHeader, AppHeaderFrame } from "@/app/(app)/_components/app-header";
import { ReaderTabBar } from "@/app/(app)/_components/reader-tab-bar";
import { ViewingAsBanner } from "@/app/(app)/_components/viewing-as-banner";
import { ArrivalSender } from "@/app/_components/arrival-sender";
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
        <FeatureFlagsFrame>
        {/* Only while an admin views Meda as this person (issue #80); nothing to hold space for otherwise. */}
        <Suspense fallback={null}>
          <ViewingAsBanner />
        </Suspense>
        <ArrivalSender />
        <AppHeader />
        {children}
        <ReaderSiteFooter />
        <Suspense fallback={null}>
          <ReaderTabBar />
        </Suspense>
        </FeatureFlagsFrame>
      </LocaleFrame>
    </Suspense>
  );
}

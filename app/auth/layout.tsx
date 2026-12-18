import { Suspense } from "react";
import { AuthShellFrame } from "@/app/auth/_components/auth-shell";
import { LocaleFrame } from "@/app/_components/locale-frame";
import { ReaderSiteFooter } from "@/app/_components/site-footer";

/**
 * The account screens speak the reader's language (a cookie), so they render per request under
 * one <Suspense>; the prerendered shell is the brand alone.
 */
export default function AuthLayout({ children }: LayoutProps<"/auth">) {
  return (
    <Suspense fallback={<AuthShellFrame />}>
      <LocaleFrame>
        {children}
        <ReaderSiteFooter />
      </LocaleFrame>
    </Suspense>
  );
}

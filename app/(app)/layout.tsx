import { AppHeader } from "@/app/(app)/_components/app-header";

/**
 * Shared frame for every in-app screen: the ones that need an account (proxy.ts sends signed-out
 * visitors to sign in) and public ones like event browsing, where the header offers sign-in instead.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <AppHeader />
      {children}
    </>
  );
}

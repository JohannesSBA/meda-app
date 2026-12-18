import { AppHeader } from "@/app/(signed-in)/_components/app-header";

/** Shared frame for every screen that needs an account (proxy.ts sends signed-out visitors to sign in). */
export default function SignedInLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <AppHeader />
      {children}
    </>
  );
}

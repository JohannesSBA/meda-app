import { UrlToast } from "@/components/ui/toaster";
import { AUTH_COPY } from "@/lib/auth/copy";
import { getLocale } from "@/lib/i18n/server";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Confirms a finished password reset on the sign-in screen, as a toast. Reads the URL, so render it inside <Suspense>. */
export async function PasswordChangedNotice({ searchParams }: { searchParams: SearchParams }) {
  const { password } = await searchParams;
  if (password !== "changed") return null;
  return <UrlToast kind="success" text={AUTH_COPY[await getLocale()].signIn.passwordChanged} param="password" />;
}

import { AUTH_COPY } from "@/lib/auth/copy";
import { getLocale } from "@/lib/i18n/server";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Confirms a finished password reset on the sign-in screen. Reads the URL, so render it inside <Suspense>. */
export async function PasswordChangedNotice({ searchParams }: { searchParams: SearchParams }) {
  const { password } = await searchParams;
  if (password !== "changed") return null;
  return (
    <p role="status" className="rounded-lg border border-rule px-4 py-3 text-base">
      {AUTH_COPY[await getLocale()].signIn.passwordChanged}
    </p>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOutAction } from "@/app/auth/actions";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { ActionButton } from "@/components/ui/action-button";
import { AUTH_COPY } from "@/lib/auth/copy";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";

const copy = AUTH_COPY.account;

export const metadata: Metadata = { title: copy.metaTitle };

// Reading the session reads cookies, so this part renders per request inside <Suspense>.
async function AccountDetails() {
  const user = await getSignedInUser();
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  return (
    <div className="grid gap-8">
      <dl className="grid gap-4 text-lg">
        <div className="grid gap-1">
          <dt className="text-base text-muted">{copy.nameLabel}</dt>
          <dd className="font-medium">{user.name}</dd>
        </div>
        <div className="grid gap-1">
          <dt className="text-base text-muted">{copy.emailLabel}</dt>
          <dd className="font-medium break-all">{user.email}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-4">
        <form action={signOutAction}>
          <ActionButton type="submit" variant="quiet">
            {copy.signOut}
          </ActionButton>
        </form>
        <Link
          href="/"
          className="rounded-sm text-base underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {copy.backHome}
        </Link>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <AuthShell title={copy.title}>
      <Suspense fallback={<p className="text-lg text-muted">{copy.loading}</p>}>
        <AccountDetails />
      </Suspense>
    </AuthShell>
  );
}

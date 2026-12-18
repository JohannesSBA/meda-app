import Link from "next/link";
import { UserMenu } from "@/app/(app)/_components/user-menu";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";

/**
 * Reads the session, so render it inside <Suspense>; the rest of the header stays static.
 * Signed-out visitors only reach public screens (proxy.ts guards the rest), so they get a
 * sign-in link instead of the menu.
 */
export async function HeaderAccount() {
  const user = await getSignedInUser();
  if (!user) {
    return (
      <Link
        href={SIGN_IN_PATH}
        className="flex min-h-11 items-center rounded-full px-4 text-base font-semibold text-ink ring-[1.5px] ring-ink ring-inset transition-colors hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {DASHBOARD_COPY.header.signIn}
      </Link>
    );
  }
  return <UserMenu user={{ name: user.name, email: user.email, image: user.image }} />;
}

/** Holds the avatar's place while the session loads, so the header doesn't shift. */
export function HeaderAccountPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex min-h-11 items-center gap-1 p-1">
      <span className="size-9 animate-pulse rounded-full bg-rule motion-reduce:animate-none" />
      <span className="size-5" />
    </div>
  );
}

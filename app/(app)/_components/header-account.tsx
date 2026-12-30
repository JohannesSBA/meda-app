import { SignInLink } from "@/app/(app)/_components/sign-in-link";
import { UserMenu } from "@/app/(app)/_components/user-menu";
import { isAdminAccount } from "@/lib/admin/access";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { loadMembership } from "@/lib/organizations/workspace";
import { canUsePublicSide } from "@/lib/public-side";
import { getLocale } from "@/lib/i18n/server";

/**
 * Reads the session, so render it inside <Suspense>; the rest of the header stays static.
 * Signed-out visitors only reach public screens (proxy.ts guards the rest), so they get a
 * sign-in link instead of the menu.
 */
export async function HeaderAccount() {
  const user = await getSignedInUser();
  if (!user) {
    return <SignInLink signInPath={SIGN_IN_PATH} label={DASHBOARD_COPY[await getLocale()].header.signIn} />;
  }
  const [admin, membership, canHost] = await Promise.all([isAdminAccount(user.id), loadMembership(user.id), canUsePublicSide()]);
  const isPartner = membership !== null;
  return (
    <div className={isPartner ? undefined : "max-md:hidden"}>
      <UserMenu user={{ name: user.name, email: user.email, image: user.image }} isAdmin={admin} isPartner={isPartner} canHost={canHost} />
    </div>
  );
}

/** Holds the avatar's place while the session loads, so the header doesn't shift. */
export function HeaderAccountPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="hidden md:flex min-h-11 items-center gap-1 p-1">
      <span className="size-9 animate-pulse rounded-full bg-rule motion-reduce:animate-none" />
      <span className="size-5" />
    </div>
  );
}

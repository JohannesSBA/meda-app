import { redirect } from "next/navigation";
import { UserMenu } from "@/app/(signed-in)/_components/user-menu";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";

/** Reads the session, so render it inside <Suspense>; the rest of the header stays static. */
export async function HeaderAccount() {
  const user = await getSignedInUser();
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);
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

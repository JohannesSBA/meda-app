import { TabBar } from "@/app/(app)/_components/tab-bar";
import { getSignedInUser } from "@/lib/auth/server";
import { loadMembership } from "@/lib/organizations/workspace";
import { canUsePublicSide } from "@/lib/public-side";

/** The phone's tab bar, for people with a regular account. Reads the session, so render it inside <Suspense>. */
export async function ReaderTabBar() {
  const user = await getSignedInUser();
  if (!user || (await loadMembership(user.id))) return null;
  return <TabBar canBrowse={await canUsePublicSide()} />;
}

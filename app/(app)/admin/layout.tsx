import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { isAdmin, isAdminAccount } from "@/lib/admin/access";
import { getSignedInSession, SECOND_STEP_SETUP_PATH } from "@/lib/auth/server";

/** Sends an admin without the second step to set it up (MED-44). Everyone else goes on, to the 404 that isn't-an-admin means. */
async function UnlessSecondStepMissing({ children }: { children: ReactNode }) {
  const session = await getSignedInSession();
  if (session && !session.impersonatedBy && (await isAdminAccount(session.user.id)) && !(await isAdmin(session.user.id))) redirect(SECOND_STEP_SETUP_PATH);
  return children;
}

/** It decides what an admin sees, not what they may do: every page and action asks `isAdmin` itself. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <UnlessSecondStepMissing>{children}</UnlessSecondStepMissing>
    </Suspense>
  );
}

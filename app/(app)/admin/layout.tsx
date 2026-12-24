import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { isAdmin, isAdminAccount } from "@/lib/admin/access";
import { getSignedInSession } from "@/lib/auth/server";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

/** Sends an admin without the second step to set it up (MED-44). Everyone else goes on, to the 404 that isn't-an-admin means. */
async function UnlessSecondStepMissing({ children }: { children: ReactNode }) {
  const session = await getSignedInSession();
  if (session && !session.impersonatedBy && (await isAdminAccount(session.user.id)) && !(await isAdmin(session.user.id))) redirect(SIGNED_IN_ROUTES.setUpSecondStep);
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

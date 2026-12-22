import { Suspense, type ReactNode } from "react";
import { sendPartnersToWorkspace } from "@/lib/organizations/workspace";

async function UnlessPartner({ children }: { children: ReactNode }) {
  await sendPartnersToWorkspace();
  return children;
}

/**
 * Layout of the pages that are only for regular accounts: a partner account goes to its workspace
 * instead (MED-18). It decides what people see, not what they may do; actions check that themselves.
 */
export function RegularPages({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <UnlessPartner>{children}</UnlessPartner>
    </Suspense>
  );
}

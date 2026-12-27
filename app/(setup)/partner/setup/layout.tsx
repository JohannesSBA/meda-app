import { Suspense, type ReactNode } from "react";
import { AppHeaderFrame } from "@/app/(app)/_components/app-header";
import { ViewingAsBanner } from "@/app/(app)/_components/viewing-as-banner";
import { WorkspaceHeader } from "@/app/(partner)/partner/_components/workspace-header";
import { LocaleFrame } from "@/app/_components/locale-frame";
import { ReaderSiteFooter } from "@/app/_components/site-footer";
import { FeatureFlagsFrame } from "@/components/feature-flags/frame";
import { requireWorkspace } from "@/lib/organizations/workspace";

async function SetupFrame({ children }: { children: ReactNode }) {
  const { organizationName } = await requireWorkspace("manageVenue");
  return (
    <>
      <WorkspaceHeader name={organizationName} />
      {children}
      <ReaderSiteFooter />
    </>
  );
}

/** The setup wizard (MED-76): the workspace's header without its menu, so each screen has one thing to do. */
export default function SetupLayout({ children }: LayoutProps<"/partner/setup">) {
  return (
    <Suspense fallback={<AppHeaderFrame />}>
      <LocaleFrame>
        <FeatureFlagsFrame>
          <Suspense fallback={null}>
            <ViewingAsBanner />
          </Suspense>
          <SetupFrame>{children}</SetupFrame>
        </FeatureFlagsFrame>
      </LocaleFrame>
    </Suspense>
  );
}

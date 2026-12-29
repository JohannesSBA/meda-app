import { Suspense, type ReactNode } from "react";
import { AppHeaderFrame } from "@/app/(app)/_components/app-header";
import { ViewingAsBanner } from "@/app/(app)/_components/viewing-as-banner";
import { WorkspaceHeader } from "@/app/(partner)/partner/_components/workspace-header";
import { WorkspaceNav } from "@/app/(partner)/partner/_components/workspace-nav";
import { ArrivalSender } from "@/app/_components/arrival-sender";
import { LocaleFrame } from "@/app/_components/locale-frame";
import { ReaderSiteFooter } from "@/app/_components/site-footer";
import { FeatureFlagsFrame } from "@/components/feature-flags/frame";
import { getLocale } from "@/lib/i18n/server";
import { requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

async function WorkspaceFrame({ children }: { children: ReactNode }) {
  const [workspace, locale] = await Promise.all([requireWorkspace(), getLocale()]);
  const copy = PARTNER_WORKSPACE_COPY[locale];
  return (
    <>
      <WorkspaceHeader name={workspace.organizationName} />
      <div className="mx-auto flex w-full max-w-7xl flex-1 md:gap-8 md:px-8">
        <WorkspaceNav access={{ role: workspace.role, seesReports: workspace.seesReports }} />
        <div className="flex min-w-0 flex-1 flex-col">
          {workspace.pausedAt ? (
            <p role="status" className="mx-4 mt-6 rounded-lg bg-clay/10 px-4 py-3 text-base font-medium md:mx-0">
              {copy.paused}
            </p>
          ) : null}
          {children}
        </div>
      </div>
      {/* The phone's tab bar is fixed over the page, and so is a screen's docked button, so the footer keeps clear of both. */}
      <div className="pb-[calc(5rem+var(--dock))] md:pb-0">
        <ReaderSiteFooter />
      </div>
    </>
  );
}

/**
 * Where a partner's owner and staff work (MED-18), each by their role (MED-64), apart from the pages everyone else sees. A
 * regular account gets a 404. Layouts don't run again between pages, so each page also calls
 * `requireWorkspace`.
 */
export default function WorkspaceLayout({ children }: LayoutProps<"/partner">) {
  return (
    <Suspense fallback={<AppHeaderFrame />}>
      <LocaleFrame toastsAboveTabBar>
        <FeatureFlagsFrame>
          <Suspense fallback={null}>
            <ViewingAsBanner />
          </Suspense>
          <ArrivalSender />
          <WorkspaceFrame>{children}</WorkspaceFrame>
        </FeatureFlagsFrame>
      </LocaleFrame>
    </Suspense>
  );
}

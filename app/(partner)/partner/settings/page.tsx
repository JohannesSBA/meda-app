import type { Metadata } from "next";
import { Section } from "@/app/(app)/settings/_components/settings-sections";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { SettingsMenu } from "@/app/(partner)/partner/settings/_components/settings-menu";
import { TeamButton } from "@/app/(partner)/partner/settings/_components/team-button";
import { showSetupListAction } from "@/app/(partner)/partner/setup-list-actions";
import { loadSecondStep } from "@/lib/auth/second-step";
import { getLocale } from "@/lib/i18n/server";
import { may } from "@/lib/organizations/rules";
import { hasStaffWelcome, loadSetupList } from "@/lib/organizations/setup-service";
import { loadOwnerSettings, requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.settings.title), robots: { index: false } };
}

/** The venue's settings are loaded for the owner only, so they never reach staff. */
async function WorkspaceSettings() {
  const [workspace, locale] = await Promise.all([requireWorkspace(), getLocale()]);
  const { organizationId, user } = workspace;
  const [venue, setupList, secondStep, hasWelcome] = await Promise.all([
    may(workspace, "manageVenue") ? loadOwnerSettings(organizationId) : null,
    loadSetupList(workspace),
    loadSecondStep(user.id),
    hasStaffWelcome(workspace),
  ]);
  const setup = PARTNER_SETUP_COPY[locale].list;
  return (
    <div className="grid gap-10">
      {setupList?.isHidden && setupList.items.length > 0 ? (
        <Section id="settings-setup-title" title={setup.title} isOpen>
          <p className="text-base">{setup.hidden}</p>
          <TeamButton action={showSetupListAction} label={setup.show} />
        </Section>
      ) : null}
      <SettingsMenu user={user} access={workspace} venue={venue} secondStep={secondStep.isOn || secondStep.use !== "not-offered" ? secondStep : null} hasWelcome={hasWelcome} now={new Date()} locale={locale} />
    </div>
  );
}

/** A short menu of settings, each on its own page (MED-84). */
export default async function PartnerSettingsPage() {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <Screen title={copy.settings.title} loading={copy.loading}>
      <WorkspaceSettings />
    </Screen>
  );
}

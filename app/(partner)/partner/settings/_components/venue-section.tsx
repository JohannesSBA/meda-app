import { Section } from "@/app/(app)/settings/_components/settings-sections";
import { ChangeRoleForm } from "@/app/(partner)/partner/settings/_components/change-role-form";
import { InviteRow, roleText } from "@/app/(partner)/partner/settings/_components/invite-row";
import { InviteStaffForm } from "@/app/(partner)/partner/settings/_components/invite-staff-form";
import { TeamButton } from "@/app/(partner)/partner/settings/_components/team-button";
import { changeRoleAction, inviteStaffAction, removeStaffAction, signOutStaffAction, withdrawInviteAction } from "@/app/(partner)/partner/settings/actions";
import { savePlaceAction } from "@/app/(partner)/partner/settings/setup-actions";
import { DEVICES_COPY } from "@/lib/devices/copy";
import { PlaceForm } from "@/app/(partner)/partner/settings/_components/place-form";
import { Spaces } from "@/app/(partner)/partner/settings/_components/spaces";
import { formatDay, formatEtb } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import type { MapTiles } from "@/lib/maps/tiles";
import type { Deal } from "@/lib/organizations/queries";
import { dealState } from "@/lib/organizations/rules";
import type { StaffInvite, TeamMember } from "@/lib/organizations/team";
import type { OwnerSettings } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import type { VenueSetting } from "@/lib/routes";
import { venueSettingTitle } from "@/lib/partner-settings-copy";
import { addisAbabaDate } from "@/lib/time";

function DealSummary({ deal, now, locale }: { deal: Deal; now: Date; locale: Locale }) {
  const copy = PARTNER_WORKSPACE_COPY[locale].deal;
  const state = dealState(deal.paidUntil, addisAbabaDate(now));
  const day = deal.paidUntil ? formatDay(deal.paidUntil, locale) : "";
  return (
    <>
      <p className="text-lg font-medium tabular-nums">{copy.amountPer[deal.dealPeriod](formatEtb(deal.dealAmountSantim, locale))}</p>
      <p className={`text-base ${state === "paid" ? "" : "font-semibold text-clay"}`}>{state === "unpaid" ? copy.unpaid : copy[state](day)}</p>
      <p className="text-base text-muted">{copy.note}</p>
    </>
  );
}

function Team({ members, invites, now, locale }: { members: TeamMember[]; invites: StaffInvite[]; now: Date; locale: Locale }) {
  const copy = PARTNER_WORKSPACE_COPY[locale].team;
  const devices = DEVICES_COPY[locale].staff;
  return (
    <>
      <p className="text-base text-muted">{copy.intro}</p>
      <ul className="divide-y divide-rule border-y border-rule">
        {members.map((member) => (
          <li key={member.userId} className="grid gap-2 py-3">
            <p className="text-lg font-medium break-words">{member.name}</p>
            <p className="text-base break-words text-muted">
              {roleText(member, locale)} · {member.email}
            </p>
            {member.role !== "owner" ? (
              <>
                <details>
                  <summary aria-label={copy.changeRoleOf(member.name)} className="min-h-11 cursor-pointer content-center text-base font-semibold text-clay">
                    {copy.changeRole}
                  </summary>
                  <ChangeRoleForm key={`${member.role}-${member.seesReports}`} access={{ role: member.role, seesReports: member.seesReports }} action={changeRoleAction.bind(null, member.userId)} />
                </details>
                <TeamButton action={signOutStaffAction.bind(null, member.userId)} label={devices.signOut} name={devices.signOutFor(member.name)} />
                <details>
                  <summary className="min-h-11 cursor-pointer content-center text-base font-semibold text-clay">{copy.remove}</summary>
                  <div className="grid gap-3 py-2">
                    <p className="text-base">{copy.removeWarning(member.name)}</p>
                    <TeamButton action={removeStaffAction.bind(null, member.userId)} label={copy.removeConfirm(member.name)} />
                  </div>
                </details>
              </>
            ) : null}
          </li>
        ))}
        {invites.map((invite) => (
          <InviteRow key={invite.id} invite={invite} withdraw={withdrawInviteAction} now={now} locale={locale} />
        ))}
      </ul>
      <InviteStaffForm action={inviteStaffAction} />
    </>
  );
}

type VenueSectionProps = { setting: Exclude<VenueSetting, "payouts">; settings: OwnerSettings; tiles: MapTiles; now: Date; locale: Locale };

/** One of the venue's settings, which only the owner sees: the pitches, where the venue is, the staff or the deal with Meda (MED-84). */
export function VenueSection({ setting, settings: { deal, spaces, place, team }, tiles, now, locale }: VenueSectionProps) {
  const parts = {
    pitches: <Spaces spaces={spaces} locale={locale} />,
    place: <PlaceForm place={place} tiles={tiles} action={savePlaceAction} />,
    team: <Team {...team} now={now} locale={locale} />,
    deal: deal ? <DealSummary deal={deal} now={now} locale={locale} /> : null,
  };
  return (
    <Section id={`settings-${setting}-title`} title={venueSettingTitle(setting, locale)} isPage>
      {parts[setting]}
    </Section>
  );
}

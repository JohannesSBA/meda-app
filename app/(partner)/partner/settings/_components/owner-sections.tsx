import { Section } from "@/app/(app)/settings/_components/settings-sections";
import { ChangeRoleForm } from "@/app/(partner)/partner/settings/_components/change-role-form";
import { InviteStaffForm } from "@/app/(partner)/partner/settings/_components/invite-staff-form";
import { TeamButton } from "@/app/(partner)/partner/settings/_components/team-button";
import { changeRoleAction, inviteStaffAction, removeStaffAction, signOutStaffAction, withdrawInviteAction } from "@/app/(partner)/partner/settings/actions";
import { savePlaceAction } from "@/app/(partner)/partner/settings/setup-actions";
import { DEVICES_COPY } from "@/lib/devices/copy";
import { PlaceForm } from "@/app/(partner)/partner/settings/_components/place-form";
import { Spaces } from "@/app/(partner)/partner/settings/_components/spaces";
import type { OrganizationSpaceRow } from "@/lib/db/schema";
import { formatDay, formatEtb } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import type { MapTiles } from "@/lib/maps/tiles";
import type { Deal } from "@/lib/organizations/queries";
import type { KnownPlace } from "@/lib/organizations/space-setup";
import { dealState, type Access } from "@/lib/organizations/rules";
import type { StaffInvite, TeamMember } from "@/lib/organizations/team";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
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

function roleText({ role, seesReports }: Access, locale: Locale): string {
  const { roles, withReports } = PARTNER_WORKSPACE_COPY[locale].team;
  return seesReports ? `${roles[role]}, ${withReports}` : roles[role];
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
          <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-3 sm:flex-nowrap">
            <div className="min-w-0">
              <p className="text-lg font-medium break-words">{invite.email}</p>
              <p className="text-base text-muted">
                {roleText(invite, locale)} · {invite.expiresAt.getTime() <= now.getTime() ? copy.expired : copy.invited(formatDay(addisAbabaDate(invite.expiresAt), locale))}
              </p>
            </div>
            <div className="shrink-0">
              <TeamButton action={withdrawInviteAction.bind(null, invite.id)} label={copy.withdraw} name={copy.withdrawFor(invite.email)} />
            </div>
          </li>
        ))}
      </ul>
      <InviteStaffForm action={inviteStaffAction} />
    </>
  );
}

type OwnerSectionsProps = { deal: Deal | null; spaces: OrganizationSpaceRow[]; place: KnownPlace | null; tiles: MapTiles; team: { members: TeamMember[]; invites: StaffInvite[] }; now: Date; locale: Locale };

/** What only the owner sees in Settings: the pitches, where the venue is, the staff and the deal with Meda. */
export function OwnerSections({ deal, spaces, place, tiles, team, now, locale }: OwnerSectionsProps) {
  const copy = PARTNER_WORKSPACE_COPY[locale];
  return (
    <>
      <Section id="settings-spaces-title" title={PARTNER_SPACES_COPY[locale].title}>
        <Spaces spaces={spaces} locale={locale} />
      </Section>
      <Section id="settings-place-title" title={SPACE_SETUP_COPY[locale].place.title}>
        <PlaceForm place={place} tiles={tiles} action={savePlaceAction} />
      </Section>
      <Section id="settings-staff-title" title={copy.team.title}>
        <Team {...team} now={now} locale={locale} />
      </Section>
      {deal ? (
        <Section id="settings-deal-title" title={copy.deal.title}>
          <DealSummary deal={deal} now={now} locale={locale} />
        </Section>
      ) : null}
    </>
  );
}

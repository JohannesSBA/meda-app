import Link from "next/link";
import type { ReactNode } from "react";
import { InviteRow, roleText } from "@/app/(partner)/partner/settings/_components/invite-row";
import { InviteStaffForm } from "@/app/(partner)/partner/settings/_components/invite-staff-form";
import { leaveSetupStepAction } from "@/app/(setup)/partner/setup/actions";
import { inviteFromSetupAction, withdrawFromSetupAction } from "@/app/(setup)/partner/setup/team-actions";
import { StepButton } from "@/app/(setup)/partner/setup/_components/step-button";
import { actionClassName } from "@/components/ui/action-styles";
import type { Locale } from "@/lib/i18n/locales";
import type { StaffInvite, TeamMember } from "@/lib/organizations/team";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { PARTNER_SETUP_INVITE } from "@/lib/routes";

type TeamStepProps = { team: { members: TeamMember[]; invites: StaffInvite[] }; /** Whether the owner said that others work here. */ isInviting: boolean; now: Date; nav: ReactNode; locale: Locale };

/** Asks whether anyone else works here, then invites them one after another (MED-79). */
export function TeamStep({ team, isInviting, now, nav, locale }: TeamStepProps) {
  const copy = PARTNER_SETUP_COPY[locale].team;
  const staff = team.members.filter(({ role }) => role !== "owner");
  const hasTeam = staff.length + team.invites.length > 0;
  if (!hasTeam && !isInviting) {
    return (
      <>
        <div className="flex flex-wrap gap-3">
          <Link href={PARTNER_SETUP_INVITE} className={actionClassName("primary")}>
            {copy.someone}
          </Link>
          <StepButton action={leaveSetupStepAction.bind(null, "team")} label={copy.justMe} look="quiet" />
        </div>
        {nav}
      </>
    );
  }
  return (
    <>
      {hasTeam ? (
        <section aria-labelledby="setup-team-title" className="grid gap-3">
          <h2 id="setup-team-title" className="text-xl font-semibold">
            {copy.added}
          </h2>
          <ul className="divide-y divide-rule border-y border-rule">
            {staff.map((member) => (
              <li key={member.userId} className="py-3">
                <p className="text-lg font-medium break-words">{member.name}</p>
                <p className="text-base break-words text-muted">
                  {roleText(member, locale)} · {member.email}
                </p>
              </li>
            ))}
            {team.invites.map((invite) => (
              <InviteRow key={invite.id} invite={invite} withdraw={withdrawFromSetupAction} now={now} locale={locale} />
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-labelledby="setup-invite-title" className="grid gap-4">
        <h2 id="setup-invite-title" className="text-xl font-semibold">
          {hasTeam ? copy.another : copy.first}
        </h2>
        <InviteStaffForm action={inviteFromSetupAction} />
      </section>
      {nav}
    </>
  );
}

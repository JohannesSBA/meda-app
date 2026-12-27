import type { TeamFormState } from "@/app/(partner)/partner/settings/actions";
import { TeamButton } from "@/app/(partner)/partner/settings/_components/team-button";
import { formatDay } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import type { Access } from "@/lib/organizations/rules";
import type { StaffInvite } from "@/lib/organizations/team";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { addisAbabaDate } from "@/lib/time";

export function roleText({ role, seesReports }: Access, locale: Locale): string {
  const { roles, withReports } = PARTNER_WORKSPACE_COPY[locale].team;
  return seesReports ? `${roles[role]}, ${withReports}` : roles[role];
}

type InviteRowProps = { invite: StaffInvite; withdraw: (inviteId: string) => Promise<TeamFormState>; now: Date; locale: Locale };

/** Someone invited who hasn't joined yet, in Settings and in the setup wizard (MED-79). */
export function InviteRow({ invite, withdraw, now, locale }: InviteRowProps) {
  const copy = PARTNER_WORKSPACE_COPY[locale].team;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3 sm:flex-nowrap">
      <div className="min-w-0">
        <p className="text-lg font-medium break-words">{invite.email}</p>
        <p className="text-base text-muted">
          {roleText(invite, locale)} · {invite.expiresAt.getTime() <= now.getTime() ? copy.expired : copy.invited(formatDay(addisAbabaDate(invite.expiresAt), locale))}
        </p>
      </div>
      <div className="shrink-0">
        <TeamButton action={withdraw.bind(null, invite.id)} label={copy.withdraw} name={copy.withdrawFor(invite.email)} />
      </div>
    </li>
  );
}

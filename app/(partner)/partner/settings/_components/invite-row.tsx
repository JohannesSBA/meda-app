import type { TeamFormState } from "@/app/(partner)/partner/settings/actions";
import { TeamButton } from "@/app/(partner)/partner/settings/_components/team-button";
import { ListRow } from "@/components/ui/list-row";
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
  const until = invite.expiresAt.getTime() <= now.getTime() ? copy.expired : copy.invited(formatDay(addisAbabaDate(invite.expiresAt), locale));
  return (
    <ListRow
      title={invite.email}
      detail={`${roleText(invite, locale)} · ${until}`}
      opens={<TeamButton action={withdraw.bind(null, invite.id)} label={copy.withdraw} name={copy.withdrawFor(invite.email)} />}
    />
  );
}

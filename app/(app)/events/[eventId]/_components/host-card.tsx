import Link from "next/link";
import { UserAvatar } from "@/app/(app)/_components/user-avatar";
import { VerifiedBadge } from "@/app/(app)/_components/verified-badge";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { formatCount, formatMonthYear } from "@/lib/format";
import { GROUPS_COPY } from "@/lib/groups-copy";
import type { HostCard as HostCardData } from "@/lib/hosts/card-queries";
import type { Locale } from "@/lib/i18n/locales";

type HostCardProps = {
  /** What Meda knows about the host, or null for an older event or a deleted account. */
  host: HostCardData | null;
  /** The group the event belongs to, if any; `href` only for its members, since its page is theirs alone. */
  group: { name: string; verified: boolean; membersOnly: boolean; href: string | null } | null;
  /** The host's public profile, when they have one. */
  profileHref: string | null;
  locale: Locale;
};

const LINK =
  "rounded-sm font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * Who is hosting the event and their record on Meda (issue #84), so people can judge a host
 * before they pay: how long they've been here, how many events they've run and how many guests
 * actually turned up. The card opens the host's public profile
 * (their name's link is stretched over it); members also get a link to the event's group.
 */
export function HostCard({ host, group, profileHref, locale }: HostCardProps) {
  const copy = EVENT_PAGE_COPY[locale];
  const words = copy.hostCard;
  const name = host?.name ?? copy.unknownHost;

  return (
    <section aria-labelledby="host-card" className={`relative grid gap-4 rounded-lg border border-rule p-5 ${profileHref ? "transition-colors hover:border-clay has-[a[data-profile]:focus-visible]:outline-2 has-[a[data-profile]:focus-visible]:outline-offset-2 has-[a[data-profile]:focus-visible]:outline-ink" : ""}`}>
      <h2 id="host-card" className="text-base text-muted">
        {words.heading}
      </h2>
      <div className="flex items-center gap-4">
        <UserAvatar user={{ name, email: "", image: host?.image ?? null }} size="medium" />
        <div className="grid min-w-0 gap-0.5">
          <p className="text-xl font-semibold break-words">
            {profileHref ? (
              <Link href={profileHref} data-profile className="underline decoration-rule decoration-2 underline-offset-4 outline-none after:absolute after:inset-0">
                {name}
              </Link>
            ) : (
              name
            )}
          </p>
          {host ? (
            <p className="text-base text-muted">
              <time dateTime={host.onMedaSince.toISOString()}>{words.onMedaSince(formatMonthYear(host.onMedaSince.toISOString(), locale))}</time>
            </p>
          ) : null}
        </div>
      </div>

      {host ? (
        host.eventsHosted === 0 ? (
          <p className="text-base">{words.newHost}</p>
        ) : (
          <dl className="grid grid-cols-2 gap-4">
            <div className="grid gap-0.5">
              <dt className="text-base text-muted">{words.eventsHosted}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{formatCount(host.eventsHosted, locale)}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-base text-muted">{words.guestsCheckedIn}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{formatCount(host.guestsCheckedIn, locale)}</dd>
            </div>
          </dl>
        )
      ) : null}

      {group ? (
        <div className="grid gap-1 border-t border-rule pt-4">
          {/* Raised above the stretched link, so the badge and the group link keep working. */}
          <p className="text-lg">
            {words.groupOf(group.membersOnly ? copy.membersOnlyGame(group.name) : group.name)}{" "}
            {group.verified ? (
              <span className="relative z-10">
                <VerifiedBadge {...GROUPS_COPY[locale].verified} />
              </span>
            ) : null}
          </p>
          {group.href ? (
            <Link href={group.href} className={`${LINK} relative z-10 justify-self-start text-base`}>
              {words.seeGroup}
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

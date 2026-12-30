import { CoverThumb } from "@/app/(app)/_components/cover-thumb";
import { PictureRow } from "@/app/(app)/_components/picture-row";
import { VerifiedBadge } from "@/app/(app)/_components/verified-badge";
import { GROUPS_COPY } from "@/lib/groups-copy";
import type { MyGroup } from "@/lib/groups/queries";
import type { Locale } from "@/lib/i18n/locales";
import { groupPath } from "@/lib/routes";

/** One of the person's groups in a list: its picture, name, what and where it is, and whether they run it. */
export function GroupLine({ group, cover, locale }: { group: MyGroup; cover: string | null; locale: Locale }) {
  const copy = GROUPS_COPY[locale];
  return (
    <PictureRow
      picture={<CoverThumb url={cover} label={group.name} />}
      title={
        <>
          {group.name} {group.verifiedAt ? <VerifiedBadge variant="inline" {...copy.verified} /> : null}
        </>
      }
      detail={[copy.kinds[group.kind].label, group.area, copy.members(group.memberCount)].filter(Boolean).join(" · ")}
      value={group.role === "organizer" ? <span className="font-normal text-muted">{copy.organizing}</span> : null}
      href={groupPath(group.id)}
    />
  );
}

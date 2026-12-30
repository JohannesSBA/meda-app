import type { ReactNode } from "react";
import { UserAvatar } from "@/app/(app)/_components/user-avatar";
import { formatCount } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

type PersonRecordProps = {
  name: string;
  /** For initials when there is neither a name nor a picture; never shown. */
  email?: string;
  image: string | null;
  /** The button on their picture that changes it, on their own profile. */
  pictureControl?: ReactNode;
  /** What they've done on Meda, most telling first. */
  counts: readonly { label: string; count: number }[];
  locale: Locale;
  /** Lines under the name. */
  children: ReactNode;
};

/** Who someone is, at the top of their profile: the public one and their own (`/profile`) look the same. */
export function PersonRecord({ name, email = "", image, pictureControl, counts, locale, children }: PersonRecordProps) {
  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <UserAvatar user={{ name, email, image }} size="large" />
          {pictureControl}
        </div>
        <div className="grid min-w-0 gap-0.5">
          <h1 className="font-title text-3xl break-words md:text-4xl">{name}</h1>
          {children}
        </div>
      </div>
      <dl className="grid auto-cols-fr grid-flow-col gap-2 rounded-2xl bg-raised px-2 py-4 text-center">
        {counts.map(({ label, count }) => (
          <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
            <dt className="text-sm leading-snug break-words text-muted">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{formatCount(count, locale)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

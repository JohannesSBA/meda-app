import type { ReactNode } from "react";
import { UserAvatar } from "@/app/(app)/_components/user-avatar";
import { formatCount } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

type PersonRecordProps = {
  name: string;
  /** For initials when there is neither a name nor a picture; never shown. */
  email?: string;
  image: string | null;
  /** What they've done on Meda, most telling first. */
  counts: readonly { label: string; count: number }[];
  locale: Locale;
  /** Lines under the name. */
  children: ReactNode;
};

/** Who someone is, at the top of their profile: the public one and their own (`/profile`) look the same. */
export function PersonRecord({ name, email = "", image, counts, locale, children }: PersonRecordProps) {
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center lg:grid-cols-1">
        <UserAvatar user={{ name, email, image }} size="large" />
        <div className="grid min-w-0 grid-cols-1 gap-2">
          <h1 className="font-title text-4xl break-words md:text-5xl">{name}</h1>
          {children}
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-10 gap-y-4">
        {counts.map(({ label, count }) => (
          <div key={label} className="grid gap-0.5">
            <dt className="text-base text-muted">{label}</dt>
            <dd className="text-3xl font-semibold tabular-nums">{formatCount(count, locale)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

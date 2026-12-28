import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "@/app/(app)/_components/icons";

type ListRowProps = {
  title: ReactNode;
  /** One muted line under the title. */
  detail?: ReactNode;
  /** What comes before the title, such as a time. */
  lead?: ReactNode;
  /** The one number or word that answers the row, such as "12 of 14". Without one, a row that opens something ends in an arrow. */
  value?: ReactNode;
  /** Makes the whole row open this address. */
  href?: string;
  /** Buttons that act on the row, below it. They stay on top of the row's link. */
  children?: ReactNode;
};

/** One line of any list: a name, one muted line and one number. It is the same everywhere, so people learn it once. Goes in a `ul` or `ol`. */
export function ListRow({ title, detail, lead, value, href, children }: ListRowProps) {
  return (
    <li className="relative grid gap-2 border-b border-rule py-3.5">
      <div className="flex min-h-11 items-center gap-4">
        {lead ? <span className="w-18 shrink-0 text-base text-muted tabular-nums">{lead}</span> : null}
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-lg leading-snug font-semibold break-words">
            {href ? (
              <Link href={href} className="after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-ink">
                {title}
              </Link>
            ) : (
              title
            )}
          </span>
          {detail ? <span className="text-base break-words text-muted">{detail}</span> : null}
        </span>
        {value ? <span className="shrink-0 text-right text-base font-semibold tabular-nums">{value}</span> : null}
        {!value && href ? <ChevronRightIcon className="size-5 shrink-0 text-muted" /> : null}
      </div>
      {children ? <div className="relative z-1">{children}</div> : null}
    </li>
  );
}

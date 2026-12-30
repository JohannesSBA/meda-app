import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "@/app/(app)/_components/icons";

type ListRowProps = {
  title: ReactNode;
  /** One muted line under the title. */
  detail?: ReactNode;
  /** What comes before the title, such as a time. */
  lead?: ReactNode;
  /** A small round picture before the title. */
  picture?: ReactNode;
  /** The one number or word that answers the row, such as "12 of 14". Without one, a row that opens something ends in an arrow. */
  value?: ReactNode;
  /** Makes the whole row open this address. */
  href?: string;
  /** What the row unfolds to when pressed, instead of opening an address. */
  opens?: ReactNode;
  /** What the row is about, for screen readers, when its title alone doesn't say. */
  label?: string;
  /** Starts unfolded, when it is the only one or what the person came for. */
  isOpen?: boolean;
  /** Rows that share this unfold one at a time, so a screen never shows more than one main button. */
  onlyOneOf?: string;
  /** Buttons that act on the row, below it. They stay on top of the row's link. */
  children?: ReactNode;
};

/** One line of any list: a name, one muted line and one number. It is the same everywhere, so people learn it once. Goes in a `ul` or `ol`. */
export function ListRow({ title, detail, lead, picture, value, href, opens, label, isOpen = false, onlyOneOf, children }: ListRowProps) {
  const line = (
    <>
      {lead ? <span className="w-18 shrink-0 text-base text-muted tabular-nums">{lead}</span> : null}
      {picture}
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
    </>
  );
  if (opens) {
    return (
      <li aria-label={label} className="border-b border-rule">
        <details name={onlyOneOf} open={isOpen} className="group/row">
          <summary className="flex min-h-18 cursor-pointer list-none items-center gap-4 py-3.5 hover:bg-ink/3 focus-visible:outline-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden">
            {line}
            <ChevronDownIcon className="size-5 shrink-0 text-muted group-open/row:rotate-180" />
          </summary>
          <div className="grid justify-items-start gap-4 pt-1 pb-6">{opens}</div>
        </details>
      </li>
    );
  }
  return (
    <li aria-label={label} className="relative grid gap-2 border-b border-rule py-3.5">
      <div className="flex min-h-11 items-center gap-4">{line}</div>
      {children ? <div className="relative z-1">{children}</div> : null}
    </li>
  );
}

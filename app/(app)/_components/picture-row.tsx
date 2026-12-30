import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "@/app/(app)/_components/icons";

type PictureRowProps = {
  picture: ReactNode;
  title: ReactNode;
  /** One muted line under the title. */
  detail: ReactNode;
  /** What matters in this list, such as the price. Without one the row ends in an arrow. */
  value?: ReactNode;
  href: string;
};

/** An event or a group in a guest's list: its picture, name, one line and one value. Space separates the rows, not rules. Goes in a `ul`. */
export function PictureRow({ picture, title, detail, value, href }: PictureRowProps) {
  return (
    <li className="relative -mx-2 flex items-center gap-4 rounded-xl p-2 transition-colors hover:bg-ink/4 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-ink">
      {picture}
      <span className="grid min-w-0 flex-1 gap-0.5">
        <Link href={href} className="text-lg leading-snug font-semibold break-words outline-none after:absolute after:inset-0">
          {title}
        </Link>
        <span className="text-base leading-snug break-words text-muted">{detail}</span>
      </span>
      {value ? <span className="shrink-0 text-right text-base font-semibold tabular-nums">{value}</span> : <ChevronRightIcon className="size-5 shrink-0 text-muted" />}
    </li>
  );
}

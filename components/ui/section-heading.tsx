import Link from "next/link";
import { TEXT_LINK } from "@/components/ui/link-styles";

type SectionHeadingProps = {
  /** The heading's id, for the section's `aria-labelledby`. */
  id: string;
  title: string;
  /** The way to all of what the section shows some of. */
  more?: { href: string; text: string };
};

/** A section's title, with the way to the full list on the same line. */
export function SectionHeading({ id, title, more }: SectionHeadingProps) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {more ? (
        <Link href={more.href} className={`${TEXT_LINK} tap-area text-base`}>
          {more.text}
        </Link>
      ) : null}
    </div>
  );
}

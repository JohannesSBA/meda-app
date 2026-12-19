import Image from "next/image";
import { initialsFor } from "@/lib/initials";

const SIZES = {
  /** A row in an event or group list. */
  row: { pixels: 72, shape: "size-14 md:size-[4.5rem]", text: "text-lg md:text-xl" },
} as const;

/**
 * An event's or a group's cover picture in a list (issue #78), or, until it has one, the first
 * letters of `label` (the event's type or the group's name) on Meda green. Decorative: the
 * title next to it carries the name.
 */
export function CoverThumb({ url, label, size = "row" }: { url: string | null; label: string; size?: keyof typeof SIZES }) {
  const { pixels, shape, text } = SIZES[size];
  if (url) {
    // Stored files are already resized and cached for good, so the optimizer has nothing to add.
    return <Image src={url} alt="" width={pixels} height={pixels} unoptimized className={`${shape} shrink-0 rounded-md bg-rule/40 object-cover`} />;
  }
  return (
    <span
      aria-hidden="true"
      data-testid="cover-fallback"
      className={`${shape} ${text} grid shrink-0 place-items-center rounded-md bg-pitch font-display font-semibold tracking-wide text-chalk`}
    >
      {initialsFor(label, label)}
    </span>
  );
}

import Image from "next/image";
import { initialsFor } from "@/lib/initials";

/**
 * A group's cover picture in a list (issue #78), or, until it has one, the first letters of its
 * name on Meda green. Decorative: the name next to it says it.
 */
export function CoverThumb({ url, label }: { url: string | null; label: string }) {
  // Stored files are already resized and cached for good, so the optimizer has nothing to add.
  if (url) return <Image src={url} alt="" width={64} height={64} unoptimized className="size-16 shrink-0 rounded-xl bg-rule/40 object-cover" />;
  return (
    <span aria-hidden="true" data-testid="cover-fallback" className="grid size-16 shrink-0 place-items-center rounded-xl bg-pitch text-xl font-semibold tracking-wide text-chalk">
      {initialsFor(label, label)}
    </span>
  );
}

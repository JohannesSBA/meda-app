import Image from "next/image";
import { CoverArt } from "@/app/(app)/_components/cover-art";

/** An event's cover in a list, or a drawing of what kind of event it is until it has one. Decorative: the title beside it carries the name. */
export function EventThumb({ url, kind }: { url: string | null; kind: string }) {
  // Stored files are already resized and cached for good, so the optimizer has nothing to add.
  if (url) return <Image src={url} alt="" width={64} height={64} unoptimized className="size-16 shrink-0 rounded-xl bg-rule/40 object-cover" />;
  return <CoverArt kind={kind} className="size-16 rounded-xl" iconClassName="size-8" />;
}

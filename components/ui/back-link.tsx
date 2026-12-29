import Link from "next/link";
import { ChevronRightIcon } from "@/app/(app)/_components/icons";

/** The way back to the list a screen came from, above its title. Quieter than a link in the text. */
export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="tap-area flex items-center gap-1 justify-self-start rounded-sm text-base text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
      <ChevronRightIcon className="size-5 rotate-180" />
      {children}
    </Link>
  );
}

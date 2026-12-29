import Link from "next/link";

/** A switch between views of one screen. Plain links, so it works before JavaScript loads and keeps the URL shareable. */
export function ViewLinks({ label, links }: { label: string; links: readonly { href: string; text: string; isCurrent: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex max-w-full gap-1 justify-self-start overflow-x-auto rounded-full bg-ink/6 p-1">
      {links.map(({ href, text, isCurrent }) => (
        <Link
          key={href}
          href={href}
          aria-current={isCurrent ? "page" : undefined}
          className="flex min-h-11 shrink-0 items-center rounded-full px-5 py-2 text-base font-semibold text-muted not-aria-[current=page]:hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {text}
        </Link>
      ))}
    </nav>
  );
}

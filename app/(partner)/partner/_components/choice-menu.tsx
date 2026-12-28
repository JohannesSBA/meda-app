import Link from "next/link";
import { ChevronDownIcon } from "@/app/(app)/_components/icons";

export type MenuGroup = { label: string; links: readonly { href: string; text: string; isCurrent: boolean }[] };

/** Choices behind one button: what the calendar shows on phones, or which month of the money. Works before JavaScript loads. */
export function ChoiceMenu({ label, current: shown, groups }: { label: string; /** What the button says, when the picked choice is too long for it. */ current?: string; groups: readonly MenuGroup[] }) {
  const current = groups.flatMap(({ links }) => links.filter(({ isCurrent }) => isCurrent));
  return (
    // A new address closes it: the key makes it another one.
    <details key={current.map(({ href }) => href).join()} className="group relative shrink-0">
      <summary
        aria-label={`${label}: ${current.map(({ text }) => text).join(", ")}`}
        className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-lg bg-ink/8 px-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden"
      >
        {shown ?? current[0]?.text}
        <ChevronDownIcon className="size-5 group-open:rotate-180" />
      </summary>
      <div className="absolute right-0 z-10 mt-2 grid max-h-[44dvh] w-56 gap-2 overflow-y-auto overscroll-contain rounded-xl border border-rule bg-raised p-2 shadow-lg shadow-ink/10">
        {groups.map((group) => (
          <nav key={group.label} aria-label={group.label} className="grid not-first:border-t not-first:border-rule not-first:pt-2">
            {group.links.map(({ href, text, isCurrent }) => (
              <Link
                key={href}
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                className="flex min-h-11 items-center rounded-lg px-3 text-base font-medium break-words hover:bg-ink/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink aria-[current=page]:bg-ink aria-[current=page]:font-semibold aria-[current=page]:text-paper"
              >
                {text}
              </Link>
            ))}
          </nav>
        ))}
      </div>
    </details>
  );
}

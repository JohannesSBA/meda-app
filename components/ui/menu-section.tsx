import type { ReactNode } from "react";
import { ChevronDownIcon } from "@/app/(app)/_components/icons";

type MenuSectionProps = {
  /** The heading's id. */
  id: string;
  title: string;
  /** How it stands now, on one line, so most people never need to open it. */
  state?: string;
  /** Starts opened, when it is what the person came for. */
  isOpen?: boolean;
  children: ReactNode;
};

/** One part of a long screen as a line of a short menu: its name, how it stands, and the rest once opened. Works before JavaScript loads. */
export function MenuSection({ id, title, state, isOpen = false, children }: MenuSectionProps) {
  return (
    <section aria-labelledby={id} className="border-b border-rule">
      <details open={isOpen} className="group/menu">
        <summary className="grid min-h-18 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-4 gap-y-0.5 py-3.5 hover:bg-ink/3 focus-visible:outline-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden">
          <h2 id={id} className="col-start-1 text-lg leading-snug font-semibold">
            {title}
          </h2>
          {state ? <span className="col-start-1 truncate text-base text-muted tabular-nums">{state}</span> : null}
          <ChevronDownIcon className="col-start-2 row-span-2 row-start-1 size-5 text-muted group-open/menu:rotate-180" />
        </summary>
        <div className="grid gap-4 pt-1 pb-6">{children}</div>
      </details>
    </section>
  );
}

import type { ReactNode } from "react";

/**
 * A screen's main button, with at most one quiet one beside it. On phones they sit within
 * thumb reach above the tab bar, where there is one, whatever the page is scrolled to; `--dock` in `app/globals.css`
 * keeps toasts and the end of the page clear of them. On a computer they stay where they are written.
 */
export function ActionDock({ children }: { children: ReactNode }) {
  return (
    <div
      data-action-dock
      className="flex gap-3 max-md:fixed max-md:inset-x-0 max-md:bottom-[var(--tab-bar)] max-md:shadow-[0_3rem_0_var(--paper)] max-md:z-10 max-md:border-t max-md:border-rule max-md:bg-paper max-md:px-4 max-md:py-3 max-md:*:flex-1"
    >
      {children}
    </div>
  );
}

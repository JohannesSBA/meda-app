import type { ReactNode } from "react";
import { CloseIcon } from "@/app/(app)/_components/icons";

type SheetProps = {
  /** Goes on the button that opens it, as `popoverTarget`. */
  id: string;
  title: string;
  /** The close button's name. */
  close: string;
  children: ReactNode;
};

/** Choices that would crowd a screen: a sheet from the bottom on phones, a dialog on a computer. A native popover, so it opens without JavaScript and closes with Escape. */
export function Sheet({ id, title, close, children }: SheetProps) {
  const titleId = `${id}-title`;
  return (
    <div
      id={id}
      popover="auto"
      role="dialog"
      aria-labelledby={titleId}
      className="mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-paper px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink backdrop:bg-black/50 md:m-auto md:w-[30rem] md:rounded-2xl md:px-6 md:pt-4"
    >
      <div className="flex items-center justify-between gap-4 pb-3">
        <h2 id={titleId} className="text-xl font-semibold">
          {title}
        </h2>
        <button
          type="button"
          popoverTarget={id}
          popoverTargetAction="hide"
          aria-label={close}
          className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-ink"
        >
          <CloseIcon />
        </button>
      </div>
      {children}
    </div>
  );
}

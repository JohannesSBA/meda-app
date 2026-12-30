import type { ReactNode } from "react";

type AskFirstProps = {
  /** What it does, such as "Ban". Pressing it does nothing yet. */
  summary: string;
  /** The same with whom it is about, for screen readers. */
  label?: string;
  /** What happens then. */
  help: string;
  children: ReactNode;
};

/** A step that takes something away, folded behind its name: it says what will happen, and only the button inside does it. */
export function AskFirst({ summary, label, help, children }: AskFirstProps) {
  return (
    <details className="w-full">
      <summary
        aria-label={label}
        className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-sm text-base font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden"
      >
        {summary}
      </summary>
      <div className="mt-1 grid max-w-xl justify-items-start gap-3 rounded-lg bg-raised p-4">
        <p className="text-base text-muted">{help}</p>
        {children}
      </div>
    </details>
  );
}

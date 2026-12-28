import type { ReactNode } from "react";

type LeadCardProps = {
  /** The id of the heading inside. */
  labelledBy: string;
  /** On a computer the second of two children, the buttons, sits beside the first. */
  actionsBeside?: boolean;
  children: ReactNode;
};

/** The one card on a screen, for its answer: what is next, how full it is. Everything else sits on the page itself. */
export function LeadCard({ labelledBy, actionsBeside = false, children }: LeadCardProps) {
  return (
    <section aria-labelledby={labelledBy} className={`grid min-w-0 gap-4 rounded-2xl bg-raised p-4 md:p-6 ${actionsBeside ? "md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:gap-8" : ""}`}>
      {children}
    </section>
  );
}

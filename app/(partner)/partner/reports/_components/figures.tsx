import type { ReactNode } from "react";

export type Figure = { label: string; value: string; detail?: string };

/** Numbers side by side, each under what it counts. */
export function Figures({ figures }: { figures: readonly Figure[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-3">
      {figures.map(({ label, value, detail }) => (
        <div key={label} className="grid content-start gap-0.5">
          <dt className="text-base text-muted">{label}</dt>
          <dd className="text-2xl font-semibold">{value}</dd>
          {detail ? <dd className="text-sm text-muted">{detail}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

/** One part of the report under its title. */
export function ReportSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid min-w-0 content-start gap-4">
      <h3 id={id} className="text-2xl font-semibold">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** A thin bar as long as `part`, 0 to 1. The number it draws is always written beside it. */
export function Bar({ part }: { part: number }) {
  return (
    <span aria-hidden="true" className="block h-2 rounded-r-full bg-ink/6">
      <span className="block h-full rounded-r-full bg-chart" style={{ width: `${Math.min(part, 1) * 100}%` }} />
    </span>
  );
}

/** Sums side by side, each under its name. */
export function MoneyTotals({ rows }: { rows: readonly (readonly [label: string, amount: string])[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-3 md:grid-cols-4">
      {rows.map(([label, amount]) => (
        <div key={label} className="grid content-start gap-0.5">
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{amount}</dd>
        </div>
      ))}
    </dl>
  );
}

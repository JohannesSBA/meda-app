import { EVENT_GRIDS } from "@/app/(app)/_components/event-grid-styles";

/** Holds the grid's shape while events load. */
export function EventGridPlaceholder({ label, count = 6 }: { label: string; count?: number }) {
  return (
    <div role="status" aria-label={label} className={EVENT_GRIDS.page}>
      {Array.from({ length: count }, (_, card) => (
        <span key={card} className="grid gap-3">
          <span className="aspect-[3/2] animate-pulse rounded-lg bg-rule motion-reduce:animate-none" />
          <span className="h-6 w-3/4 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
          <span className="h-5 w-1/2 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
        </span>
      ))}
    </div>
  );
}

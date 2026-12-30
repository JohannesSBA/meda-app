import { EVENT_GRIDS } from "@/app/(app)/_components/event-grid-styles";

/** Holds the grid's shape while events load. */
export function EventGridPlaceholder({ label, count = 6 }: { label: string; count?: number }) {
  return (
    <div role="status" aria-label={label} className={EVENT_GRIDS.page}>
      {Array.from({ length: count }, (_, card) => (
        <span key={card} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 sm:grid-cols-1 sm:gap-3">
          <span className="row-span-2 aspect-square animate-pulse rounded-xl sm:row-auto sm:aspect-[3/2] bg-rule motion-reduce:animate-none" />
          <span className="h-6 w-3/4 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
          <span className="h-5 w-1/2 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
        </span>
      ))}
    </div>
  );
}

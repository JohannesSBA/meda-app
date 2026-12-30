import { CategoryIcon } from "@/app/(app)/_components/category-icon";
import { categoryOf, type EventCategoryId } from "@/lib/events/categories";

/** Soft tints of Meda's own colors, so a list without photos still reads as different things. */
const TINTS: Record<EventCategoryId, string> = {
  football: "bg-pitch text-chalk",
  running: "bg-clay/15 text-ink",
  wellness: "bg-ink/10 text-ink",
  sports: "bg-pitch text-chalk",
  social: "bg-clay/15 text-ink",
  culture: "bg-ink/10 text-ink",
  learning: "bg-pitch text-chalk",
  other: "bg-clay/15 text-ink",
};

/** Stands in for an event's cover until it has one: a drawing of what kind of event it is. Decorative. */
export function CoverArt({ kind, className, iconClassName }: { kind: string; className: string; iconClassName: string }) {
  const { id } = categoryOf(kind);
  return (
    <span aria-hidden="true" data-testid="cover-fallback" className={`grid shrink-0 place-items-center ${TINTS[id]} ${className}`}>
      <CategoryIcon id={id} className={iconClassName} />
    </span>
  );
}

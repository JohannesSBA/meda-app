import type { ReactNode } from "react";
import { Icon } from "@/app/(app)/_components/icons";
import type { EventCategoryId } from "@/lib/events/categories";

const DRAWINGS: Record<EventCategoryId, ReactNode> = {
  football: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m12 8 3.8 2.8-1.5 4.4H9.7l-1.5-4.4zM12 8V3.5M15.8 10.8l4.3-1.4M14.3 15.2l2.7 3.7M9.7 15.2 7 18.9M8.2 10.8 3.9 9.4" />
    </>
  ),
  running: (
    <>
      <circle cx="14.5" cy="4.8" r="1.8" />
      <path d="m7 10 3.5-2.3 3.3 1.6-2.3 5 3 2.4.4 4.3M11.5 14.3 9.8 17 5.5 17.6M13.8 9.3l1.7 2.4 3.3.4" />
    </>
  ),
  wellness: (
    <>
      <circle cx="12" cy="5" r="1.9" />
      <path d="M12 9.5v5M12 10l-3 2.5-2.8 3.3M12 10l3 2.5 2.8 3.3M5 19.5c2-2.6 4.5-3.8 7-5 2.5 1.2 5 2.4 7 5zM9.5 19.5l3.5-2" />
    </>
  ),
  sports: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5v17M6 6c3.4 3.3 3.4 8.7 0 12M18 6c-3.4 3.3-3.4 8.7 0 12" />
    </>
  ),
  social: (
    <>
      <path d="M4 5h11v8H9l-3 2.7V13H4z" />
      <path d="M18 9h2.5v8H19v2.5L16 17h-5v-1.2" />
    </>
  ),
  culture: (
    <>
      <path d="M9 17.5V6l10-2v11.5" />
      <circle cx="6.8" cy="17.5" r="2.2" />
      <circle cx="16.8" cy="15.5" r="2.2" />
    </>
  ),
  learning: (
    <>
      <path d="M12 6.5C10 5 7 4.6 3.5 5v13c3.5-.4 6.5 0 8.5 1.5 2-1.5 5-1.9 8.5-1.5V5C17 4.6 14 5 12 6.5zM12 6.5v13" />
    </>
  ),
  other: <path d="m12 4 2.3 5.1 5.5.6-4.1 3.7 1.2 5.5L12 16.1l-4.9 2.8 1.2-5.5-4.1-3.7 5.5-.6z" />,
};

/** What kind of event it is, as a drawing. The words beside it say it too. */
export function CategoryIcon({ id, className }: { id: EventCategoryId; className?: string }) {
  return <Icon className={className}>{DRAWINGS[id]}</Icon>;
}

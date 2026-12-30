import type { ComponentType, ReactNode } from "react";

type EmptyStateProps = {
  Icon: ComponentType<{ className?: string }>;
  title: string;
  body: string;
  /** What to do about it: one main button and at most one quiet one. */
  children?: ReactNode;
  heading?: "h1" | "h2" | "h3";
};

/** A place with nothing in it yet: a drawing, what will be here, and how to start. */
export function EmptyState({ Icon, title, body, children, heading: Heading = "h2" }: EmptyStateProps) {
  return (
    <div className="grid justify-items-center gap-5 rounded-2xl bg-raised px-5 py-8 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-pitch text-chalk">
        <Icon className="size-8" />
      </span>
      <div className="grid gap-1.5">
        <Heading className={Heading === "h1" ? "font-title text-4xl md:text-5xl" : "text-xl font-semibold text-balance"}>{title}</Heading>
        <p className="max-w-prose text-base text-pretty text-muted">{body}</p>
      </div>
      {children ? <div className="flex flex-wrap justify-center gap-3">{children}</div> : null}
    </div>
  );
}

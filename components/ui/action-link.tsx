import type { ComponentProps } from "react";

type ActionLinkProps = ComponentProps<"a"> & {
  variant?: "primary" | "quiet";
};

const BASE =
  "inline-flex min-h-12 items-center justify-center rounded-lg px-5 py-3 text-base font-semibold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink md:text-lg";

const VARIANTS = {
  primary: "bg-clay text-on-clay hover:bg-clay/90",
  quiet: "text-clay ring-[1.5px] ring-current ring-inset hover:bg-clay/10",
} as const;

/** A link styled as an action. Use for in-page anchors and routes alike. */
export function ActionLink({ variant = "primary", className, ...props }: ActionLinkProps) {
  return <a className={[BASE, VARIANTS[variant], className].filter(Boolean).join(" ")} {...props} />;
}

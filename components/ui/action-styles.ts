/**
 * Shared look for links and buttons that start an action, so both stay in step. `primary` is the
 * one main action of a screen, and the only thing filled with clay; everything else is `quiet`.
 */
export const ACTION_BASE =
  "inline-flex min-h-12 items-center justify-center rounded-lg px-5 py-3 text-base font-semibold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink md:text-lg";

export const ACTION_VARIANTS = {
  primary: "bg-clay text-on-clay hover:bg-clay/90",
  quiet: "bg-ink/8 text-ink hover:bg-ink/12",
} as const;

export type ActionVariant = keyof typeof ACTION_VARIANTS;

export function actionClassName(variant: ActionVariant, className?: string): string {
  return [ACTION_BASE, ACTION_VARIANTS[variant], className].filter(Boolean).join(" ");
}

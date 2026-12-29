import { useId } from "react";

type VerifiedBadgeProps = {
  /** "Verified", in the reader's language. */
  label: string;
  /** What the badge means, shown when it is tapped or hovered. */
  explain: string;
  /**
   * `button` (default) can be tapped to read what the badge means. `inline` is for places already
   * inside a link, where a button isn't allowed: the meaning is in its title and accessible name.
   */
  variant?: "button" | "inline";
};

function Check() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-[1em] shrink-0">
      <path
        fill="currentColor"
        d="M10 1.5l2.1 1.6 2.6-.2.8 2.5 2.2 1.4-.8 2.5.8 2.5-2.2 1.4-.8 2.5-2.6-.2L10 18.5l-2.1-1.6-2.6.2-.8-2.5-2.2-1.4.8-2.5-.8-2.5 2.2-1.4.8-2.5 2.6.2z"
      />
      <path fill="none" stroke="var(--paper)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="M6.6 10.2l2.2 2.2 4.6-4.8" />
    </svg>
  );
}

/**
 * Meda's verified badge for a group (issue #79): only admins can give it. The button opens a
 * native popover with what it means, so it needs no client script.
 */
export function VerifiedBadge({ label, explain, variant = "button" }: VerifiedBadgeProps) {
  const id = useId();
  const look = "inline-flex items-center gap-1 rounded-full bg-good/10 px-2 py-0.5 align-middle text-sm font-semibold text-good";
  if (variant === "inline") {
    return (
      <span role="img" aria-label={explain} title={explain} className={look}>
        <Check />
        <span aria-hidden="true">{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-block align-middle font-sans">
      <button
        type="button"
        popoverTarget={id}
        aria-label={`${label}: ${explain}`}
        title={explain}
        className={`${look} tap-area min-h-8 cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
      >
        <Check />
        {label}
      </button>
      <span
        id={id}
        popover="auto"
        className="m-auto max-w-xs rounded-lg border border-rule bg-paper p-4 text-base font-normal text-ink shadow-md backdrop:bg-ink/20"
      >
        {explain}
      </span>
    </span>
  );
}

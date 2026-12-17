import Link from "next/link";

type SwitchLinkProps = { prompt: string; label: string; href: string };

/** "New here? Create an account" style link between the two auth screens. */
export function SwitchLink({ prompt, label, href }: SwitchLinkProps) {
  return (
    <p>
      <span className="text-muted">{prompt}</span>{" "}
      <Link
        href={href}
        className="rounded-sm font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {label}
      </Link>
    </p>
  );
}

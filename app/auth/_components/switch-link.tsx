import { ReturnPathLink } from "@/app/auth/_components/return-path";

type SwitchLinkProps = { prompt: string; label: string; href: string };

/** "New here? Create an account" style link between the two auth screens. */
export function SwitchLink({ prompt, label, href }: SwitchLinkProps) {
  return (
    <p>
      <span className="text-muted">{prompt}</span> <ReturnPathLink href={href}>{label}</ReturnPathLink>
    </p>
  );
}

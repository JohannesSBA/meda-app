import { TextLink } from "@/app/auth/_components/text-link";

type SwitchLinkProps = { prompt: string; label: string; href: string };

/** "New here? Create an account" style link between the two auth screens. */
export function SwitchLink({ prompt, label, href }: SwitchLinkProps) {
  return (
    <p>
      <span className="text-muted">{prompt}</span> <TextLink href={href}>{label}</TextLink>
    </p>
  );
}

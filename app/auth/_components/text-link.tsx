import Link from "next/link";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";

/** A plain link between auth screens, such as "Back to sign in". */
export function TextLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className={TEXT_LINK}>
      {children}
    </Link>
  );
}
